// Safaricom Daraja Express STK Push for KodiFlow tenant payments.
// Deploy with: supabase functions deploy mpesa-stk-push
// Required secrets: MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE,
// MPESA_PASSKEY, MPESA_CALLBACK_URL, MPESA_ENV (sandbox | production).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by Supabase automatically.

import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface StkPushBody {
  unitId?: string
  unitCode?: string
  amount?: number
  phone?: string
  payerName?: string | null
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function normalizeKenyanPhone(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const digits = value.replace(/\D/g, '')
  const local = digits.startsWith('254')
    ? digits.slice(3)
    : digits.startsWith('0')
      ? digits.slice(1)
      : digits

  return /^[17]\d{8}$/.test(local) ? `254${local}` : null
}

// Daraja expects the timestamp in East Africa Time (UTC+3).
function darajaTimestamp(): string {
  const nairobi = new Date(Date.now() + 3 * 60 * 60 * 1000)
  return nairobi.toISOString().replace(/\D/g, '').slice(0, 14)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  try {
    const body = (await req.json()) as StkPushBody
    const amount = Math.round(Number(body.amount))
    const phone = normalizeKenyanPhone(body.phone)
    const unitCode = String(body.unitCode ?? '').trim()
    const unitId = String(body.unitId ?? '').trim()

    if (!phone) {
      return jsonResponse({ error: 'A valid Kenyan M-Pesa phone number is required.' }, 400)
    }

    if (!unitCode) {
      return jsonResponse({ error: 'The unit account reference is required.' }, 400)
    }

    if (!Number.isFinite(amount) || amount < 1) {
      return jsonResponse({ error: 'Amount must be at least KES 1.' }, 400)
    }

    const consumerKey = Deno.env.get('MPESA_CONSUMER_KEY')
    const consumerSecret = Deno.env.get('MPESA_CONSUMER_SECRET')
    const shortcode = Deno.env.get('MPESA_SHORTCODE')
    const passkey = Deno.env.get('MPESA_PASSKEY')
    const callbackUrl = Deno.env.get('MPESA_CALLBACK_URL')

    if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackUrl) {
      return jsonResponse(
        {
          error: 'M-Pesa Daraja credentials are not configured yet.',
          code: 'MPESA_NOT_CONFIGURED',
        },
        503,
      )
    }

    const baseUrl =
      Deno.env.get('MPESA_ENV') === 'production'
        ? 'https://api.safaricom.co.ke'
        : 'https://sandbox.safaricom.co.ke'
    const authorization = btoa(`${consumerKey}:${consumerSecret}`)
    const tokenResponse = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${authorization}` } },
    )

    if (!tokenResponse.ok) {
      return jsonResponse({ error: `Daraja OAuth failed (${tokenResponse.status}).` }, 502)
    }

    const tokenPayload = (await tokenResponse.json()) as { access_token?: string }
    const accessToken = tokenPayload.access_token

    if (!accessToken) {
      return jsonResponse({ error: 'Daraja did not return an access token.' }, 502)
    }

    const timestamp = darajaTimestamp()
    const password = btoa(`${shortcode}${passkey}${timestamp}`)
    // Paybill deployments use CustomerPayBillOnline; till (buy goods) uses
    // CustomerBuyGoodsOnline. Override with MPESA_TRANSACTION_TYPE if needed.
    const transactionType =
      Deno.env.get('MPESA_TRANSACTION_TYPE') ?? 'CustomerPayBillOnline'
    const stkResponse = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: transactionType,
        Amount: amount,
        PartyA: phone,
        PartyB: shortcode,
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: unitCode,
        TransactionDesc: `Rent payment ${unitCode}`,
      }),
    })

    const stkPayload = (await stkResponse.json().catch(() => ({}))) as Record<string, unknown>

    if (!stkResponse.ok) {
      return jsonResponse(
        { error: 'Daraja rejected the STK push.', detail: stkPayload },
        502,
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const checkoutRequestId =
      typeof stkPayload.CheckoutRequestID === 'string' ? stkPayload.CheckoutRequestID : null

    if (supabaseUrl && serviceRoleKey && checkoutRequestId) {
      const supabase = createClient(supabaseUrl, serviceRoleKey)
      const { error } = await supabase.from('mpesa_stk_requests').insert({
        id: `stk-${checkoutRequestId}`,
        checkout_request_id: checkoutRequestId,
        merchant_request_id:
          typeof stkPayload.MerchantRequestID === 'string'
            ? stkPayload.MerchantRequestID
            : null,
        unit_id: unitId || null,
        unit_code: unitCode,
        phone,
        amount,
        payer_name: body.payerName ?? null,
        status: 'pending',
      })

      if (error) {
        console.error('Could not persist STK request:', error.message)
      }
    }

    return jsonResponse(stkPayload)
  } catch (error) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : 'Unexpected error.' },
      500,
    )
  }
})
