/**
 * 信令地址：HTTPS 页面必须用 wss（Safari 会拦截 ws 混合内容）。
 * 开发默认走 Vite 代理：wss://<当前 host>/signal → ws://127.0.0.1:8787
 */
export function resolveSignalUrl(): string {
  const configured = import.meta.env.VITE_SIGNAL_URL?.trim()
  if (configured) return configured

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${window.location.host}/signal`
}
