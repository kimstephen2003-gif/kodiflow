import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  Plus,
  UserRound,
  X,
} from 'lucide-react'
import { Button } from './Button'
import { WhatsAppIcon } from './WhatsAppIcon'
import { useKodi } from '../context/KodiContext'
import { checkRateLimit, resetRateLimit } from '../lib/security'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import {
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_PHONE_HREF,
  SUPPORT_PROVIDER,
  SUPPORT_WHATSAPP_URL,
} from '../lib/support'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface FieldErrors {
  ownerName?: string
  email?: string
  password?: string
  confirmPassword?: string
}

function inputClass(hasError: boolean, rightPadding = 'pr-sm'): string {
  return `focus-ring mt-xs w-full rounded-sm border bg-background py-sm pl-2xl ${rightPadding} text-label text-text placeholder:text-text-muted ${
    hasError
      ? 'border-danger hover:border-danger focus-ring-danger'
      : 'border-border hover:border-secondary/40'
  }`
}

export function AuthModal() {
  const {
    isAuthModalOpen,
    authMode,
    setAuthMode,
    closeAuthModal,
    signIn,
    signUp,
    setActivePage,
    enterDemoMode,
    user,
  } = useKodi()
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [info, setInfo] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [oauthBusy, setOauthBusy] = useState(false)
  const [forgotBusy, setForgotBusy] = useState(false)
  const previousUserIdRef = useRef<string | null>(user?.id ?? null)
  const [lockout, setLockout] = useState<{
    mode: 'signin' | 'signup' | 'forgot'
    message: string
    seconds: number
  } | null>(null)
  const [recoveryOpen, setRecoveryOpen] = useState(() => {
    if (typeof window === 'undefined' || !supabase) {
      return false
    }

    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    return (
      searchParams.get('type') === 'recovery' || hashParams.get('type') === 'recovery'
    )
  })
  const [recoveryPassword, setRecoveryPassword] = useState('')
  const [recoveryConfirm, setRecoveryConfirm] = useState('')
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false)
  const [showRecoveryConfirm, setShowRecoveryConfirm] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')
  const [recoveryBusy, setRecoveryBusy] = useState(false)
  const [recoveryDone, setRecoveryDone] = useState(false)

  useEffect(() => {
    if (!isAuthModalOpen) {
      return
    }

    setFieldErrors({})
    setFormError('')
    setInfo('')
  }, [isAuthModalOpen])

  // Close only on a genuine sign-in transition. Token refreshes and metadata
  // updates keep the same user id, so they never close an unrelated modal.
  useEffect(() => {
    const nextUserId = user?.id ?? null
    const previousUserId = previousUserIdRef.current
    previousUserIdRef.current = nextUserId

    if (!nextUserId || previousUserId === nextUserId || !isAuthModalOpen) {
      return
    }

    clearHomeRequest()
    closeAuthModal()
    setActivePage('workspace')
  }, [closeAuthModal, isAuthModalOpen, setActivePage, user])

  useEffect(() => {
    if (!lockout || lockout.seconds <= 0) {
      return
    }

    const timer = window.setTimeout(() => {
      setLockout((current) =>
        current ? { ...current, seconds: Math.max(0, current.seconds - 1) } : current,
      )
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [lockout])

  const isLockedOut = Boolean(lockout && lockout.seconds > 0 && lockout.mode === authMode)
  const forgotLockout =
    lockout && lockout.mode === 'forgot' && lockout.seconds > 0 ? lockout : null

  useEffect(() => {
    if (!isAuthModalOpen) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeAuthModal()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isAuthModalOpen, closeAuthModal])

  // Supabase sends landlords back from the reset email with a recovery token:
  // either the PASSWORD_RECOVERY auth event or ?type=recovery (tokens often
  // arrive in the URL hash). Both open the "Set New Landlord Password" dialog.
  useEffect(() => {
    if (!supabase) {
      return
    }

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true)
        setRecoveryDone(false)
        setRecoveryError('')
        setRecoveryPassword('')
        setRecoveryConfirm('')
      }
    })

    return () => data.subscription.unsubscribe()
  }, [])

  async function handleForgotPassword() {
    setFormError('')
    setInfo('')
    const trimmedEmail = email.trim()

    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFieldErrors((current) => ({
        ...current,
        email: 'Enter the email address on your owner account first.',
      }))
      return
    }

    if (!supabase) {
      setFormError('Cloud sign-in is not configured. Add Supabase environment variables.')
      return
    }

    const resetLimit = checkRateLimit(
      `owner_password_reset:${trimmedEmail.toLowerCase()}`,
      3,
      60_000,
    )

    if (!resetLimit.allowed) {
      setLockout({
        mode: 'forgot',
        message: 'Too many password reset attempts.',
        seconds: resetLimit.retryAfterSeconds,
      })
      return
    }

    setForgotBusy(true)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: window.location.origin,
      })

      if (error) {
        throw error
      }

      setInfo('Password reset link sent. Check your inbox (and spam folder).')
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Could not send the reset link. Try again.',
      )
    } finally {
      setForgotBusy(false)
    }
  }

  async function handleRecoverySubmit(event: FormEvent) {
    event.preventDefault()
    setRecoveryError('')

    if (!supabase) {
      setRecoveryError('Cloud sign-in is not configured. Add Supabase environment variables.')
      return
    }

    if (recoveryPassword.length < 6) {
      setRecoveryError('Your new password must be at least 6 characters.')
      return
    }

    if (recoveryPassword !== recoveryConfirm) {
      setRecoveryError('Passwords do not match')
      return
    }

    setRecoveryBusy(true)

    try {
      const { error } = await supabase.auth.updateUser({ password: recoveryPassword })

      if (error) {
        throw error
      }

      setRecoveryDone(true)
      setRecoveryPassword('')
      setRecoveryConfirm('')

      const url = new URL(window.location.href)
      url.searchParams.delete('type')
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    } catch (error) {
      setRecoveryError(
        error instanceof Error ? error.message : 'Could not update the password. Try again.',
      )
    } finally {
      setRecoveryBusy(false)
    }
  }

  async function handleGoogle() {
    if (!supabase) {
      setFormError('Cloud sign-in is not configured. Add Supabase environment variables.')
      return
    }

    setOauthBusy(true)
    setFormError('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    })

    if (error) {
      setFormError(error.message)
      setOauthBusy(false)
    }
  }

  function clearHomeRequest() {
    if (typeof window === 'undefined') {
      return
    }

    const url = new URL(window.location.href)
    url.searchParams.delete('home')
    url.searchParams.delete('welcome')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function handleBackHome() {
    closeAuthModal()
    setActivePage('showcase')

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.set('home', '1')
      url.searchParams.delete('welcome')
      window.history.replaceState(
        null,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      )
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (isLockedOut) {
      return
    }

    const nextErrors: FieldErrors = {}

    if (authMode === 'signup' && !ownerName.trim()) {
      nextErrors.ownerName = 'Owner or company name is required.'
    }

    if (!email.trim()) {
      nextErrors.email = 'Email is required.'
    } else if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (!password) {
      nextErrors.password = 'Password is required.'
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.'
    }

    if (authMode === 'signup') {
      if (!confirmPassword) {
        nextErrors.confirmPassword = 'Confirm your password.'
      } else if (password && password !== confirmPassword) {
        nextErrors.confirmPassword = 'Passwords do not match'
      }
    }

    setFieldErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) {
      return
    }

    const normalizedEmail = email.trim().toLowerCase()

    if (authMode === 'signin') {
      const emailLimit = checkRateLimit(`owner_signin:${normalizedEmail}`, 5, 60_000)
      const deviceLimit = checkRateLimit('owner_signin_device', 8, 60_000)

      if (!emailLimit.allowed || !deviceLimit.allowed) {
        const retryAfterSeconds = Math.max(
          1,
          !emailLimit.allowed ? emailLimit.retryAfterSeconds : deviceLimit.retryAfterSeconds,
        )
        setLockout({
          mode: 'signin',
          message: 'Too many failed sign-in attempts.',
          seconds: retryAfterSeconds,
        })
        return
      }
    } else {
      const signupLimit = checkRateLimit(`owner_signup:${normalizedEmail}`, 3, 60_000)

      if (!signupLimit.allowed) {
        setLockout({
          mode: 'signup',
          message: 'Too many sign-up attempts.',
          seconds: signupLimit.retryAfterSeconds,
        })
        return
      }
    }

    setIsSubmitting(true)
    setFormError('')
    setInfo('')

    try {
      if (authMode === 'signin') {
        await signIn(email, password)
        resetRateLimit(`owner_signin:${normalizedEmail}`)
        resetRateLimit('owner_signin_device')
        setLockout(null)
        clearHomeRequest()
        closeAuthModal()
        setActivePage('workspace')
      } else {
        const hasSession = await signUp(ownerName, email, password)

        if (hasSession) {
          clearHomeRequest()
          closeAuthModal()
          setActivePage('workspace')
        } else {
          setInfo(
            'Account created. Check your inbox to confirm your email, then sign in to open your workspace.',
          )
          setAuthMode('signin')
          setPassword('')
          setConfirmPassword('')
        }
      }
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Authentication failed. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const alertMessage =
    lockout && lockout.seconds > 0
      ? `${lockout.message} Try again in ${lockout.seconds}s.`
      : formError

  return (
    <>
      <AnimatePresence>
        {isAuthModalOpen ? (
        <motion.div
          key="auth-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-md"
        >
          <button
            type="button"
            aria-label="Close authentication modal"
            onClick={closeAuthModal}
            className="absolute inset-0"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="pulse-box relative max-h-screen w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
          >
            <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
              <div>
                <p className="flex items-center gap-xs text-caption uppercase tracking-wide text-accent">
                  <Building2 className="size-3.5" aria-hidden="true" />
                  Owner workspace
                </p>
                <h2 id="auth-modal-title" className="mt-xs text-section text-primary">
                  {authMode === 'signin' ? 'Owner Sign In' : 'Create Owner Account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close authentication modal"
                className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mt-md grid grid-cols-2 gap-xs rounded-full border border-border bg-background p-xs"
            >
              {(['signin', 'signup'] as const).map((mode) => {
                const isActive = authMode === mode
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setAuthMode(mode)
                      setFieldErrors({})
                      setFormError('')
                      setConfirmPassword('')
                      setShowConfirmPassword(false)
                    }}
                    className={`focus-ring relative rounded-full px-sm py-xs text-label ${
                      isActive
                        ? 'text-primary-contrast'
                        : 'text-text-muted hover:bg-surface hover:text-text'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-primary"
                      />
                    ) : null}
                    <span className="relative z-10">
                      {mode === 'signin' ? 'Sign In' : 'Create Owner Account'}
                    </span>
                  </button>
                )
              })}
            </div>

            {!isSupabaseConfigured ? (
              <p
                role="status"
                className="mt-md rounded-sm border border-warning/30 bg-warning/10 p-sm text-caption text-warning"
              >
                Cloud sync is not configured in this environment. Set{' '}
                <span className="font-mono">VITE_SUPABASE_URL</span> and{' '}
                <span className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</span> to enable owner
                accounts. The demo workspace stays fully available.
              </p>
            ) : null}

            <div className="mt-md space-y-sm">
              <button
                type="button"
                onClick={() => {
                  void handleGoogle()
                }}
                disabled={oauthBusy || !isSupabaseConfigured}
                className="focus-ring inline-flex w-full items-center justify-center gap-sm rounded-md border border-[#E2DDD2] bg-white px-md py-sm text-label font-semibold text-[#1E293B] hover:bg-[#F6F3EC] disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
              >
                {oauthBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <GoogleIcon />
                )}
                {oauthBusy ? 'Redirecting to Google…' : 'Continue with Google'}
              </button>
              <div className="flex items-center gap-sm text-caption text-text-muted">
                <span className="h-px flex-1 bg-border" aria-hidden="true" />
                or continue with email
                <span className="h-px flex-1 bg-border" aria-hidden="true" />
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              noValidate
              aria-busy={isSubmitting}
              className="mt-md space-y-md"
            >
              <AnimatePresence initial={false} mode="wait">
                {authMode === 'signup' ? (
                  <motion.div
                    key="owner-name-field"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="overflow-hidden"
                  >
                    <label htmlFor="auth-owner-name" className="text-label text-text">
                      Owner / Company Name
                    </label>
                    <div className="relative">
                      <UserRound
                        className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-owner-name"
                        name="ownerName"
                        value={ownerName}
                        onChange={(event) => {
                          setOwnerName(event.target.value)
                          setFieldErrors((current) => ({ ...current, ownerName: undefined }))
                          setFormError('')
                        }}
                        placeholder="e.g. Kamau Properties Ltd"
                        autoComplete="organization"
                        aria-invalid={Boolean(fieldErrors.ownerName)}
                        aria-describedby={
                          fieldErrors.ownerName ? 'auth-owner-name-error' : undefined
                        }
                        className={inputClass(Boolean(fieldErrors.ownerName))}
                      />
                    </div>
                    {fieldErrors.ownerName ? (
                      <p id="auth-owner-name-error" className="mt-xs text-caption text-danger">
                        {fieldErrors.ownerName}
                      </p>
                    ) : null}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div>
                <label htmlFor="auth-email" className="text-label text-text">
                  Email
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                      setFieldErrors((current) => ({ ...current, email: undefined }))
                      setFormError('')
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                    className={inputClass(Boolean(fieldErrors.email))}
                  />
                </div>
                {fieldErrors.email ? (
                  <p id="auth-email-error" className="mt-xs text-caption text-danger">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="auth-password" className="text-label text-text">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole
                    className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value)
                      setFieldErrors((current) => ({ ...current, password: undefined }))
                      setFormError('')
                    }}
                    placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Your password'}
                    autoComplete={
                      authMode === 'signup' ? 'new-password' : 'current-password'
                    }
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password ? 'auth-password-error' : undefined
                    }
                    className={inputClass(Boolean(fieldErrors.password), 'pr-2xl')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted hover:bg-surface-subtle hover:text-text"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p id="auth-password-error" className="mt-xs text-caption text-danger">
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              {authMode === 'signup' ? (
                <div>
                  <label htmlFor="auth-confirm-password" className="text-label text-text">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value)
                        setFieldErrors((current) => ({
                          ...current,
                          confirmPassword: undefined,
                        }))
                        setFormError('')
                      }}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={
                        fieldErrors.confirmPassword
                          ? 'auth-confirm-password-error'
                          : undefined
                      }
                      className={inputClass(Boolean(fieldErrors.confirmPassword), 'pr-2xl')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((current) => !current)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted hover:bg-surface-subtle hover:text-text"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.confirmPassword ? (
                    <p
                      id="auth-confirm-password-error"
                      className="mt-xs text-caption text-danger"
                    >
                      {fieldErrors.confirmPassword}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {authMode === 'signin' ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      void handleForgotPassword()
                    }}
                    disabled={forgotBusy || Boolean(forgotLockout)}
                    className="focus-ring rounded-sm text-caption font-semibold text-accent hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                  >
                    {forgotBusy
                      ? 'Sending reset link…'
                      : forgotLockout
                        ? `Try again in ${forgotLockout.seconds}s`
                        : 'Forgot password?'}
                  </button>
                </div>
              ) : null}

              {alertMessage ? (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="alert"
                  className="flex items-start gap-xs rounded-sm border border-danger/30 bg-danger/10 p-sm text-caption text-danger"
                >
                  <AlertCircle className="mt-px size-4 shrink-0" aria-hidden="true" />
                  {alertMessage}
                </motion.p>
              ) : null}

              {info ? (
                <p
                  role="status"
                  className="rounded-sm border border-success/30 bg-success/10 p-sm text-caption text-success"
                >
                  {info}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={!isSupabaseConfigured || isSubmitting || isLockedOut}
                className="w-full"
              >
                {isSubmitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : authMode === 'signin' ? (
                  <ArrowRight className="size-4" aria-hidden="true" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isSubmitting
                  ? authMode === 'signin'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : authMode === 'signin'
                    ? 'Sign In'
                    : 'Create Owner Account'}
              </Button>

              <p className="text-center text-caption text-text-muted">
                No account needed to explore.{' '}
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="focus-ring rounded-sm font-semibold text-accent hover:text-accent-hover"
                >
                  Continue in demo mode
                </button>
              </p>
            </form>

            <div className="mt-md flex flex-col gap-xs border-t border-border pt-sm text-caption text-text-muted sm:flex-row sm:items-center sm:justify-between">
              <p className="flex flex-wrap items-center gap-xs">
                Need help? {SUPPORT_PROVIDER}:
                <a
                  href={SUPPORT_PHONE_HREF}
                  className="focus-ring inline-flex items-center gap-1 rounded-sm text-royal hover:underline"
                >
                  <Phone className="size-3.5" aria-hidden="true" />
                  {SUPPORT_PHONE_DISPLAY}
                </a>
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring inline-flex items-center gap-xs rounded-sm text-success hover:underline"
                >
                  <WhatsAppIcon className="size-3.5" />
                  WhatsApp
                </a>
              </p>
              <div className="flex items-center gap-sm self-start sm:self-auto">
                <a
                  href="/?privacy=1"
                  className="focus-ring rounded-sm text-royal hover:text-electric"
                >
                  Privacy
                </a>
                <button
                  type="button"
                  onClick={handleBackHome}
                  className="focus-ring rounded-sm text-royal hover:text-electric"
                >
                  Back to Home
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {recoveryOpen ? (
          <motion.div
            key="password-recovery-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[85] flex items-center justify-center bg-background/80 p-md"
          >
            <button
              type="button"
              aria-label="Close password recovery"
              onClick={() => setRecoveryOpen(false)}
              className="absolute inset-0"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="password-recovery-title"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="pulse-box relative w-full max-w-copy rounded-lg border border-border bg-surface p-lg shadow-elevated"
            >
              <div className="flex items-start justify-between gap-sm border-b border-border pb-md">
                <div className="flex items-center gap-sm">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
                    <LockKeyhole className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-caption uppercase tracking-wide text-accent">
                      Account recovery
                    </p>
                    <h2 id="password-recovery-title" className="mt-xs text-section text-primary">
                      Set New Landlord Password
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRecoveryOpen(false)}
                  aria-label="Close password recovery"
                  className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              {recoveryDone ? (
                <div className="mt-md space-y-md">
                  <p
                    role="status"
                    className="rounded-sm border border-success/30 bg-success/10 p-sm text-caption text-success"
                  >
                    Password updated. Use your new password the next time you sign in.
                  </p>
                  <div className="flex justify-end">
                    <Button onClick={() => setRecoveryOpen(false)}>Done</Button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    void handleRecoverySubmit(event)
                  }}
                  className="mt-md space-y-md"
                >
                  <div>
                    <label htmlFor="recovery-password" className="text-label text-text">
                      New Password
                    </label>
                    <div className="relative">
                      <LockKeyhole
                        className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden="true"
                      />
                      <input
                        id="recovery-password"
                        type={showRecoveryPassword ? 'text' : 'password'}
                        value={recoveryPassword}
                        onChange={(event) => {
                          setRecoveryPassword(event.target.value)
                          setRecoveryError('')
                        }}
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="At least 6 characters"
                        autoFocus
                        className={inputClass(false, 'pr-2xl')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoveryPassword((current) => !current)}
                        aria-label={
                          showRecoveryPassword ? 'Hide new password' : 'Show new password'
                        }
                        className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted hover:bg-surface-subtle hover:text-text"
                      >
                        {showRecoveryPassword ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="recovery-confirm" className="text-label text-text">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <LockKeyhole
                        className="pointer-events-none absolute left-sm top-1/2 z-10 size-4 -translate-y-1/2 text-text-muted"
                        aria-hidden="true"
                      />
                      <input
                        id="recovery-confirm"
                        type={showRecoveryConfirm ? 'text' : 'password'}
                        value={recoveryConfirm}
                        onChange={(event) => {
                          setRecoveryConfirm(event.target.value)
                          setRecoveryError('')
                        }}
                        autoComplete="new-password"
                        maxLength={128}
                        placeholder="Repeat it exactly"
                        className={inputClass(false, 'pr-2xl')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowRecoveryConfirm((current) => !current)}
                        aria-label={
                          showRecoveryConfirm
                            ? 'Hide confirm new password'
                            : 'Show confirm new password'
                        }
                        className="focus-ring absolute right-xs top-1/2 z-10 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-text-muted hover:bg-surface-subtle hover:text-text"
                      >
                        {showRecoveryConfirm ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {recoveryError ? (
                    <p
                      role="alert"
                      className="rounded-sm border border-danger/30 bg-danger/10 p-sm text-caption text-danger"
                    >
                      {recoveryError}
                    </p>
                  ) : recoveryConfirm && recoveryPassword !== recoveryConfirm ? (
                    <p className="text-caption text-danger">Passwords do not match</p>
                  ) : null}

                  <Button
                    type="submit"
                    disabled={
                      recoveryBusy ||
                      !recoveryPassword ||
                      !recoveryConfirm ||
                      recoveryPassword !== recoveryConfirm
                    }
                    className="w-full disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                  >
                    {recoveryBusy ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LockKeyhole className="size-4" aria-hidden="true" />
                    )}
                    {recoveryBusy ? 'Updating password…' : 'Update Password'}
                  </Button>
                </form>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  )
}
