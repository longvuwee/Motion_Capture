import type { CameraStatus } from '../hooks/useHandCamera'

export const cameraMessages: Record<CameraStatus, string> = {
  off: '',
  starting: 'Starting camera. The first time can take a few seconds. Your video never leaves this device.',
  searching: 'Hold a hand up to the camera.',
  ready: 'Now pinch your thumb and index finger, then let go, to change the colors.',
  used: '',
  blocked: 'Camera access is blocked. Allow it in your browser’s site settings, then try again.',
  missing: 'No camera found. Connect one, then try again.',
  failed: 'The camera couldn’t start. Close other apps using it, then try again.',
}
