import { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Link, Navigate, Routes, Route, useLocation } from 'react-router-dom'
import Navigation from './components/Navigation'
import HomePage from './pages/HomePage'
import UploadPage from './pages/UploadPage'
import CollectionPage from './pages/CollectionPage'
import DecksPage from './pages/DecksPage'
import DeckDetailPage from './pages/DeckDetailPage'
import CommanderSelectPage from './pages/CommanderSelectPage'
import StrategyPage from './pages/StrategyPage'
import EditDeckPage from './pages/EditDeckPage'
import ChatBuilderPage from './pages/ChatBuilderPage'
import PrivacyPage from './pages/PrivacyPage'
import ClaudeModePage from './pages/ClaudeModePage'
import SettingsPage from './pages/SettingsPage'
import DraftAnalysisPage from './pages/DraftAnalysisPage'
import SyncBanner from './components/SyncBanner'
import Backdrop from './components/Backdrop'
import SectionTabs from './components/SectionTabs'
import { useStyle } from './hooks/useAppearance'
import { pageTitle } from './lib/pageTitle'
// The game table pulls in the live-connection library — loaded only when someone goes there.
const TablePage = lazy(() => import('./pages/TablePage'))
const TableRoomPage = lazy(() => import('./pages/TableRoomPage'))
const CardFitPage = lazy(() => import('./pages/CardFitPage'))
const DraftPage = lazy(() => import('./pages/DraftPage'))
const DraftHubPage = lazy(() => import('./pages/DraftHubPage'))
import { pullFromCloud, scheduleCloudPush, checkForRemoteChanges } from './lib/cloudSync'
import { goBack } from './lib/signIn'
import { checkBridge } from './lib/aiMode'
import { flushBrainOutbox } from './lib/brain'

// The start page (and the sign-in, which stands in for every page while signed out) has its own
// frame. Pages keep a comfortable reading width; a running game table takes the whole
// screen — 4–6 boards and your full hand need every pixel.
const OPEN_PAGES = ['/privacy', '/einstellungen']

function Site({ user, onLogout, children }) {
  const { pathname } = useLocation()
  const style = useStyle()
  const home = pathname === '/' || (!user && !OPEN_PAGES.includes(pathname))
  const table = /^\/spieltisch\/[^/]+/.test(pathname)
  useEffect(() => { document.title = pageTitle(pathname) }, [pathname])
  return (
    <div className="site">
      {style === 'lands' && <Backdrop still={table} />}
      <Navigation user={user} onLogout={onLogout} />
      <main className={home ? 'home' : table ? 'w-full px-2 md:px-4 py-3' : 'inner'}>
        {user && <SyncBanner />}
        {user && <SectionTabs />}
        {children}
      </main>
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Check if user is already logged in
    checkAuth()
    // Claude-Modus: look for the local bridge — a no-op unless switched on for this device.
    // Re-checked on focus, so starting/stopping the bridge shows up without a reload.
    // …and hand any logbook entries queued elsewhere (e.g. on the phone) to Obsidian.
    const checkBridgeAndFlush = () => checkBridge().then(flushBrainOutbox)
    checkBridgeAndFlush()
    window.addEventListener('focus', checkBridgeAndFlush)
    return () => window.removeEventListener('focus', checkBridgeAndFlush)
  }, [])

  // Coming back to this tab: has another device (tablet ↔ PC) saved something meanwhile?
  useEffect(() => {
    if (!user) return undefined
    const onVisible = () => { if (document.visibilityState === 'visible') checkForRemoteChanges() }
    window.addEventListener('focus', checkForRemoteChanges)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', checkForRemoteChanges)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user])

  const checkAuth = async () => {
    try {
      const response = await fetch('/.netlify/functions/auth-check', {
        credentials: 'include'
      })
      if (response.ok) {
        const data = await response.json()
        // Hydrate localStorage from the server BEFORE any page can mount and read it —
        // otherwise a page's own useState(loadCollection) would grab whatever (stale or
        // empty) was already in this browser's localStorage first. pullFromCloud() only ever
        // overwrites keys the server actually has, so on the very first login anywhere
        // (server has nothing yet) this is a no-op and this device's existing local data
        // survives untouched.
        const pulled = await pullFromCloud()
        // The pull may have brought the PC's Tailscale address (tablet) and logbook entries
        // queued on another device.
        checkBridge().then(flushBrainOutbox)
        // The FIRST device to ever log in seeds the server from its local data, instead of
        // leaving it empty until some unrelated edit triggers a push. (Not on every load —
        // that would count as a change and tell the other devices to reload.)
        if (pulled.ok && pulled.empty) scheduleCloudPush()
        if (goBack()) return
        setUser(data.user)
      }
    } catch (error) {
      console.log('Not authenticated')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await fetch('/.netlify/functions/logout', { credentials: 'include' })
    } catch (error) {
      console.error('Logout error:', error)
    } finally {
      setUser(null)
    }
  }

  if (loading) {
    return (
      <p className="site-loading" role="status">Hole deine Decks …</p>
    )
  }

  return (
    <BrowserRouter>
      <Site user={user} onLogout={handleLogout}>
        <Routes>
          <Route path="/" element={<HomePage user={user} />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/upload" element={user ? <UploadPage /> : <HomePage user={user} />} />
          <Route path="/collection" element={user ? <CollectionPage /> : <HomePage user={user} />} />
          <Route path="/decks" element={user ? <DecksPage /> : <HomePage user={user} />} />
          <Route path="/karten-pruefen" element={user ? <Suspense fallback={<p className="text-fg-muted">Lade …</p>}><CardFitPage /></Suspense> : <HomePage user={user} />} />
          <Route path="/decks/:deckName" element={user ? <DeckDetailPage /> : <HomePage user={user} />} />
          <Route path="/select-commander" element={user ? <CommanderSelectPage /> : <HomePage user={user} />} />
          <Route path="/strategy" element={user ? <StrategyPage /> : <HomePage user={user} />} />
          <Route path="/analyze" element={<Navigate to="/decks" replace />} />
          <Route path="/edit-deck" element={user ? <EditDeckPage /> : <HomePage user={user} />} />
          <Route path="/chat-builder" element={user ? <ChatBuilderPage /> : <HomePage user={user} />} />
          <Route path="/einstellungen" element={<SettingsPage />} />
          <Route path="/claude-modus" element={user ? <ClaudeModePage /> : <HomePage user={user} />} />
          <Route path="/drafts/:id/analyse" element={user ? <DraftAnalysisPage /> : <HomePage user={user} />} />
          <Route path="/draft" element={user ? <Suspense fallback={<p className="text-fg-muted">Lade Draft …</p>}><DraftHubPage user={user} /></Suspense> : <HomePage user={user} />} />
          <Route path="/draft/:draftId" element={user ? <Suspense fallback={<p className="text-fg-muted">Lade Draft …</p>}><DraftPage user={user} /></Suspense> : <HomePage user={user} />} />
          <Route path="/spieltisch" element={user ? <Suspense fallback={<p className="text-fg-muted">Lade Spieltisch …</p>}><TablePage user={user} /></Suspense> : <HomePage user={user} />} />
          <Route path="/spieltisch/:lobbyId" element={user ? <Suspense fallback={<p className="text-fg-muted">Lade Spieltisch …</p>}><TableRoomPage key={window.location.pathname} user={user} /></Suspense> : <HomePage user={user} />} />
          <Route path="*" element={
            <div className="page empty">
              <h1>Diese Seite gibt es nicht</h1>
              <p>Vielleicht ist der Link veraltet oder vertippt.</p>
              <Link to="/" className="btn-primary">Zur Startseite</Link>
            </div>
          } />
        </Routes>
      </Site>
    </BrowserRouter>
  )
}

export default App
