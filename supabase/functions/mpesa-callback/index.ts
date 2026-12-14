// Safaricom Daraja STK Push callback for KodiFlow.
// Reconciles the payment by CheckoutRequestID and AccountReference (unit code),
// records the M-Pesa receipt against the unit, and acknowledges Safaricom.
// Deploy with: supabase functions deploy mpesa-callback --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2'

interface CallbackItem {
  Name?: string
  Value?: string | number
}

interface StkCallback {
  MerchantRequestID?: string
  CheckoutRequestID?: string
  ResultCode?: number
  ResultDesc?: string
  CallbackMetadata?: { Item?: CallbackItem[] }
}

interface StkRequestRow {
  id: string
  unit_id: string | null
  unit_code: string | null
  phone: string | null
  amount: number | null
  status: string
}

const acknowledgement = { ResultCode: 0, ResultDesc: 'Accepted' }

function ackResponse(): Response {
  return new Response(JSON.stringify(acknowledgement), {
    headers: { 'Content-Type': 'application/json' },
  })
}

function parseTransactionDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{14}$/.test(value)) {
    return new Date().toISOString()
  }

  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(4, 6)) - 1
  const day = Number(value.slice(6, 8))
  const hour = Number(value.slice(8, 10))
  const minute = Number(value.slice(10, 12))
  const second = Number(value.slice(12, 14))
  const date = new Date(year, month, day, hour, minute, second)

  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return ackResponse()
  }

  try {
    const payload = (await req.json()) as { Body?: { stkCallback?: StkCallback } }
    const callback = payload.Body?.stkCallback

    if (!callback?.CheckoutRequestID) {
      return ackResponse()
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return ackResponse()
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey)
    const checkoutRequestId = callback.CheckoutRequestID
    const { data: requestData } = await supabase
      .from('mpesa_stk_requests')
      .select('*')
      .eq('checkout_request_id', checkoutRequestId)
      .maybeSingle()
    const request = requestData as StkRequestRow | null

    if (!request) {
      return ackResponse()
    }

    const items = callback.CallbackMetadata?.Item ?? []
    const item = (name: string): string | number | undefined =>
      items.find((entry) => entry.Name === name)?.Value
    const resultCode = callback.ResultCode ?? 1
    const now = new Date().toISOString()

    if (resultCode !== 0) {
      await supabase
        .from('mpesa_stk_requests')
        .update({
          status: 'failed',
          result_desc: callback.ResultDesc ?? '',
          updated_at: now,
        })
        .eq('id', request.id)

      return ackResponse()
    }

    const receipt =
      typeof item('MpesaReceiptNumber') === 'string'
        ? String(item('MpesaReceiptNumber'))
        : null
    const amount = Number(item('Amount') ?? request.amount)
    const phone = String(item('PhoneNumber') ?? request.phone ?? '')
    const paidAt = parseTransactionDate(item('TransactionDate'))

    if (!receipt || !Number.isFinite(amount) || amount <= 0) {
      return ackResponse()
    }

    // Idempotency: Safaricom may retry the callback.
    const { data: existingPayment } = await supabase
      .from('payments')
      .select('id')
      .eq('reference', receipt)
      .maybeSingle()

    if (!existingPayment && request.unit_id) {
      const { data: unitRow } = await supabase
        .from('units')
        .select('id, property_id, amount_paid')
        .eq('id', request.unit_id)
        .maybeSingle()

      if (unitRow) {
        const { data: propertyRow } = await supabase
          .from('properties')
          .select('id, user_id')
          .eq('id', unitRow.property_id)
          .maybeSingle()

        if (propertyRow) {
          const { error: paymentError } = await supabase.from('payments').insert({
            id: `pay-mpesa-${receipt}`,
            user_id: propertyRow.user_id,
            unit_id: unitRow.id,
            property_id: propertyRow.id,
            amount,
            reference: receipt,
            method: 'M-Pesa',
            paid_at: paidAt,
            recorded_by: `M-Pesa STK · ${phone}`,
          })

          if (!paymentError) {
            await supabase
              .from('units')
              .update({ amount_paid: Number(unitRow.amount_paid ?? 0) + amount })
              .eq('id', unitRow.id)
          }
        }
      }
    }

    await supabase
      .from('mpesa_stk_requests')
      .update({
        status: 'completed',
        mpesa_receipt: receipt,
        result_desc: callback.ResultDesc ?? '',
        updated_at: now,
      })
      .eq('id', request.id)

    return ackResponse()
  } catch (error) {
    console.error('M-Pesa callback error:', error)
    return ackResponse()
  }
})
