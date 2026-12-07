import type { CapacitorConfig } from '@capacitor/cli'

// Android shell for Flux. Keep appId stable: it is the Android applicationId.
const config: CapacitorConfig = {
  appId: 'com.anonymous.rsvp_doc_reader_final',
  appName: 'Flux',
  webDir: 'dist',
  backgroundColor: '#0d0f1a',
  plugins: {
    // 'css' = native insets by default + injects --safe-area-inset-* vars; env(safe-area-inset-*) is
    // correct once the page opts in with viewport-fit=cover (see enableEdgeToEdge() in platform.ts).
    SystemBars: { insetsHandling: 'css', style: 'DARK', initialViewportFitValueHint: 'cover' },
  },
}

export default config
