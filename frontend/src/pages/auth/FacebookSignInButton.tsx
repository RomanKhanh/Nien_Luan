import { useEffect, useRef, useState } from 'react'

const APP_ID = import.meta.env.VITE_FACEBOOK_APP_ID?.trim() ?? ''
const VERSION = import.meta.env.VITE_FACEBOOK_API_VERSION?.trim() || 'v24.0'
type FacebookSdk = {
  init: (options: { appId: string; version: string; cookie: boolean; xfbml: boolean; fedCM: boolean }) => void
  login: (callback: (response: { authResponse?: { accessToken?: string } }) => void,
    options: { scope: string; return_scopes: boolean; auth_type: string }) => void
}
declare global {
  interface Window { FB?: FacebookSdk; fbAsyncInit?: () => void }
}

let sdkPromise: Promise<FacebookSdk> | undefined
let sdkReady = false
function loadSdk(): Promise<FacebookSdk> {
  if (sdkPromise) return sdkPromise
  sdkPromise = new Promise<FacebookSdk>((resolve, reject) => {
    const script = document.createElement('script')
    let timer: ReturnType<typeof setTimeout>
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      reject(new Error('Không tải được Facebook. Hãy kiểm tra mạng hoặc trình chặn quảng cáo.'))
    }
    const ready = () => {
      clearTimeout(timer)
      if (!window.FB) { fail(); return }
      try {
        // Keep the explicit popup flow; app-config can otherwise default to browser-managed FedCM.
        window.FB.init({ appId: APP_ID, version: VERSION, cookie: false, xfbml: false, fedCM: false })
        sdkReady = true
        resolve(window.FB)
      } catch { fail() }
    }
    timer = setTimeout(fail, 15000)
    if (sdkReady && window.FB) { ready(); return }
    // sdk.js first installs a stub and loads its bundle asynchronously. onload alone is too early.
    window.fbAsyncInit = ready
    script.src = 'https://connect.facebook.net/vi_VN/sdk.js'
    script.async = true
    script.defer = true
    script.onerror = fail
    document.head.appendChild(script)
  }).catch((error: unknown) => { sdkPromise = undefined; throw error })
  return sdkPromise
}

export function FacebookSignInButton({ onCredential, disabled = false }: {
  onCredential: (accessToken: string) => Promise<void>
  disabled?: boolean
}) {
  const [sdk, setSdk] = useState<FacebookSdk | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [waitingForFacebook, setWaitingForFacebook] = useState(false)
  const loginAttempt = useRef(0)
  const waitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => () => {
    loginAttempt.current += 1
    clearTimeout(waitTimer.current)
  }, [])
  useEffect(() => {
    if (!APP_ID) return
    let active = true
    loadSdk().then((loaded) => { if (active) setSdk(loaded) })
      .catch((e: Error) => { if (active) setError(e.message) })
    return () => { active = false }
  }, [attempt])
  if (!APP_ID) return null

  const stopWaiting = (message: string) => {
    loginAttempt.current += 1
    clearTimeout(waitTimer.current)
    setWaitingForFacebook(false)
    setBusy(false)
    setError(message)
  }
  const login = () => {
    if (!sdk || busy) return
    if (window.location.protocol !== 'https:') {
      setError('Hãy mở website bằng HTTPS để đăng nhập Facebook. Bạn vẫn có thể đăng nhập bằng email trên trang này.')
      return
    }
    setError('')
    setBusy(true)
    setWaitingForFacebook(true)
    const currentAttempt = ++loginAttempt.current
    waitTimer.current = setTimeout(() => {
      if (loginAttempt.current === currentAttempt) {
        stopWaiting('Facebook chưa phản hồi. Hãy cho phép cửa sổ bật lên cho website này rồi thử lại.')
      }
    }, 60000)
    try {
      // Call synchronously from the click so browsers do not block the login popup.
      sdk.login((response) => {
        // Ignore duplicate callbacks and callbacks from cancelled/timed-out attempts.
        if (loginAttempt.current !== currentAttempt) return
        loginAttempt.current += 1
        clearTimeout(waitTimer.current)
        setWaitingForFacebook(false)
        const token = response.authResponse?.accessToken
        if (!token) {
          setBusy(false)
          setError('Đăng nhập Facebook đã bị hủy hoặc chưa được cho phép. Bạn có thể thử lại.')
          return
        }
        void onCredential(token).catch(() => setError('Không đăng nhập được bằng Facebook. Vui lòng thử lại.'))
          .finally(() => setBusy(false))
      }, { scope: 'public_profile,email', return_scopes: true, auth_type: 'rerequest' })
    } catch {
      stopWaiting('Không mở được Facebook. Hãy cho phép cửa sổ bật lên và thử lại.')
    }
  }
  return (
    <div className="mt-2">
      <div className="flex w-full justify-center">
        <button
          type="button"
          aria-busy={busy}
          disabled={disabled || busy || (!sdk && !error)}
          onClick={!sdk && error ? () => { setError(''); setAttempt((value) => value + 1) } : login}
          className="flex h-10 w-full min-w-[200px] max-w-[400px] items-center rounded-full border border-[#dadce0] bg-white px-3 font-['Roboto',Arial,sans-serif] text-[14px] font-medium tracking-[0.25px] text-[#3c4043] shadow-none transition-colors select-none enabled:hover:border-[#d2e3fc] enabled:hover:bg-[#f8faff] enabled:active:bg-[#edf2fa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className="mr-2 h-[18px] w-[18px] shrink-0"
          >
            <path
              fill="#1877F2"
              d="M16.7 39.8C7.2 38.1 0 29.9 0 20 0 9 9 0 20 0s20 9 20 20c0 9.9-7.2 18.1-16.7 19.8l-1.1-.9h-4.4l-1.1.9z"
            />
            <path
              fill="#FFFFFF"
              d="m27.8 25.6.9-5.6h-5.3v-3.9c0-1.6.6-2.8 3-2.8H29V8.2c-1.4-.2-3-.4-4.4-.4-4.6 0-7.8 2.8-7.8 7.8V20h-5v5.6h5v14.1c1.1.2 2.2.3 3.3.3 1.1 0 2.2-.1 3.3-.3V25.6h4.4z"
            />
          </svg>
          <span className="flex-1 truncate text-center">
            {busy ? (waitingForFacebook ? 'Đang chờ Facebook...' : 'Đang xác minh tài khoản...')
              : !sdk && error ? 'Thử tải lại Facebook' : !sdk ? 'Đang tải Facebook...' : 'Tiếp tục với Facebook'}
          </span>
        </button>
      </div>
      {waitingForFacebook && (
        <div className="mt-2 text-sm text-ink-2" role="status">
          Hoàn tất đăng nhập trong cửa sổ Facebook. Nếu không thấy cửa sổ, hãy kiểm tra biểu tượng chặn popup trên thanh địa chỉ.
          <button type="button" className="ml-1 underline" onClick={() => stopWaiting('Đã hủy chờ Facebook. Bạn có thể thử lại.')}>
            Hủy chờ
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  )
}
