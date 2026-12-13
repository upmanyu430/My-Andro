/** Plain names, short notes and vendor presets for common preinstalled apps. */

export type KnownApp = {
  name: string
  vendor: string
  note?: string
}

const KNOWN: Record<string, KnownApp> = {
  // Google
  'com.google.android.apps.photos': { name: 'Google Photos', vendor: 'Google', note: 'Photo backup and editor. Your photos stay on the phone.' },
  'com.google.android.youtube': { name: 'YouTube', vendor: 'Google' },
  'com.google.android.gm': { name: 'Gmail', vendor: 'Google' },
  'com.google.android.apps.maps': { name: 'Google Maps', vendor: 'Google' },
  'com.android.chrome': { name: 'Chrome', vendor: 'Google', note: 'Many apps open links in it. Check first.' },
  'com.google.android.apps.docs': { name: 'Google Drive', vendor: 'Google' },
  'com.google.android.calendar': { name: 'Google Calendar', vendor: 'Google' },
  'com.google.android.keep': { name: 'Google Keep', vendor: 'Google' },
  'com.google.android.apps.youtube.music': { name: 'YouTube Music', vendor: 'Google' },
  'com.google.android.apps.tachyon': { name: 'Google Meet', vendor: 'Google' },
  'com.google.android.apps.messaging': { name: 'Google Messages', vendor: 'Google', note: 'The SMS app on many phones. Check first.' },
  'com.google.android.videos': { name: 'Google TV', vendor: 'Google' },
  'com.google.android.apps.wellbeing': { name: 'Digital Wellbeing', vendor: 'Google' },
  'com.google.android.googlequicksearchbox': { name: 'Google Search', vendor: 'Google', note: 'Some launchers use it for the search bar.' },
  'com.google.android.apps.nexuslauncher': { name: 'Pixel Launcher', vendor: 'Google', note: 'Your home screen. Do not remove.' },
  'com.google.android.apps.podcasts': { name: 'Google Podcasts', vendor: 'Google' },
  'com.google.android.apps.books': { name: 'Google Play Books', vendor: 'Google' },
  'com.google.android.apps.news': { name: 'Google News', vendor: 'Google' },
  'com.google.android.projection.gearhead': { name: 'Android Auto', vendor: 'Google' },
  'com.google.android.apps.fitness': { name: 'Fit', vendor: 'Google' },
  'com.google.android.apps.walletnfcrel': { name: 'Google Wallet', vendor: 'Google', note: 'Tap-to-pay. Check first.' },
  'com.google.android.apps.nbu.files': { name: 'Files by Google', vendor: 'Google' },
  'com.google.android.apps.translate': { name: 'Google Translate', vendor: 'Google' },
  'com.google.android.apps.safetyhub': { name: 'Personal Safety', vendor: 'Google' },
  'com.google.android.apps.subscriptions.red': { name: 'Google One', vendor: 'Google' },
  'com.google.android.apps.docs.editors.docs': { name: 'Google Docs', vendor: 'Google' },
  'com.google.android.apps.docs.editors.sheets': { name: 'Google Sheets', vendor: 'Google' },
  'com.google.android.apps.docs.editors.slides': { name: 'Google Slides', vendor: 'Google' },

  // Samsung
  'com.samsung.android.bixby.agent': { name: 'Bixby Voice', vendor: 'Samsung' },
  'com.samsung.android.bixby.wakeup': { name: 'Bixby wake-up', vendor: 'Samsung' },
  'com.samsung.android.app.spage': { name: 'Samsung Free', vendor: 'Samsung' },
  'com.samsung.android.app.sbrowser': { name: 'Samsung Internet', vendor: 'Samsung' },
  'com.samsung.android.app.shealth': { name: 'Samsung Health', vendor: 'Samsung' },
  'com.samsung.android.voc': { name: 'Samsung Members', vendor: 'Samsung' },
  'com.samsung.android.game.gamehome': { name: 'Game Launcher', vendor: 'Samsung' },
  'com.samsung.android.app.tips': { name: 'Samsung Tips', vendor: 'Samsung' },
  'com.samsung.android.arzone': { name: 'AR Zone', vendor: 'Samsung' },
  'com.samsung.android.app.reminder': { name: 'Samsung Reminder', vendor: 'Samsung' },
  'com.samsung.android.email.provider': { name: 'Samsung Email', vendor: 'Samsung' },
  'com.samsung.android.app.notes': { name: 'Samsung Notes', vendor: 'Samsung', note: 'Saved notes live in this app. Check first.' },

  // Meta
  'com.facebook.katana': { name: 'Facebook', vendor: 'Meta' },
  'com.facebook.orca': { name: 'Messenger', vendor: 'Meta' },
  'com.facebook.appmanager': { name: 'Facebook App Manager', vendor: 'Meta', note: 'Updates the other Facebook apps.' },
  'com.facebook.services': { name: 'Facebook Services', vendor: 'Meta' },
  'com.facebook.system': { name: 'Facebook System', vendor: 'Meta' },

  // Microsoft
  'com.microsoft.office.outlook': { name: 'Outlook', vendor: 'Microsoft' },
  'com.microsoft.teams': { name: 'Microsoft Teams', vendor: 'Microsoft' },
  'com.microsoft.skype.raider': { name: 'Skype', vendor: 'Microsoft' },
  'com.microsoft.office.excel': { name: 'Excel', vendor: 'Microsoft' },
  'com.microsoft.office.word': { name: 'Word', vendor: 'Microsoft' },
  'com.microsoft.office.powerpoint': { name: 'PowerPoint', vendor: 'Microsoft' },
  'com.microsoft.appmanager': { name: 'Link to Windows', vendor: 'Microsoft' },

  // Amazon and others
  'com.amazon.appstore': { name: 'Amazon Appstore', vendor: 'Amazon' },
  'com.amazon.mShop.android.shopping': { name: 'Amazon Shopping', vendor: 'Amazon' },
  'com.amazon.kindle': { name: 'Kindle', vendor: 'Amazon' },
  'com.netflix.mediaclient': { name: 'Netflix', vendor: 'Other' },
  'com.spotify.music': { name: 'Spotify', vendor: 'Other' },
  'com.linkedin.android': { name: 'LinkedIn', vendor: 'Other' },
  'com.twitter.android': { name: 'X (Twitter)', vendor: 'Other' },
  'com.zhiliaoapp.musically': { name: 'TikTok', vendor: 'Other' },
  'com.booking': { name: 'Booking.com', vendor: 'Other' },
  'com.tripadvisor.tripadvisor': { name: 'Tripadvisor', vendor: 'Other' },
  'com.ebay.mobile': { name: 'eBay', vendor: 'Other' },
  'com.alibaba.aliexpresshd': { name: 'AliExpress', vendor: 'Other' },
}

export function knownApp(packageName: string): KnownApp | null {
  return KNOWN[packageName] ?? null
}

export type Preset = {
  id: string
  label: string
  test: (packageName: string) => boolean
}

export const PRESETS: Preset[] = [
  {
    id: 'google',
    label: 'Google',
    test: (name) => name.startsWith('com.google.') || name === 'com.android.chrome',
  },
  {
    id: 'samsung',
    label: 'Samsung',
    test: (name) => name.startsWith('com.samsung.') || name.startsWith('com.sec.'),
  },
  { id: 'meta', label: 'Facebook', test: (name) => name.startsWith('com.facebook.') },
  { id: 'microsoft', label: 'Microsoft', test: (name) => name.startsWith('com.microsoft.') },
  { id: 'amazon', label: 'Amazon', test: (name) => name.startsWith('com.amazon.') },
  {
    id: 'xiaomi',
    label: 'Xiaomi',
    test: (name) => name.startsWith('com.miui.') || name.startsWith('com.xiaomi.'),
  },
]
