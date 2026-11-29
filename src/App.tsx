import { KeyRound } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { startTracking, track } from './analytics'
import { hasApiKey } from './api'
import { startSpatialNav } from './spatialNav'
import Navbar from './components/Navbar'
import Browse from './pages/Browse'
import Home from './pages/Home'
import MyList from './pages/MyList'
import Search from './pages/Search'
import Sports from './pages/Sports'
import SportsWatch from './pages/SportsWatch'
import ChannelWatch from './pages/ChannelWatch'
import Watch from './pages/Watch'
import NotFound from './pages/NotFound'

// The dashboard (and Clerk) load only when someone opens /yardenos.
const AdminApp = lazy(() => import('./admin/AdminApp'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function PageViews() {
  const { pathname } = useLocation()
  useEffect(startTracking, [])
  useEffect(() => track('page_view'), [pathname])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/yardenos/*" element={<Suspense fallback={null}><AdminApp /></Suspense>} />
        <Route path="*" element={<Site />} />
      </Routes>
    </BrowserRouter>
  )
}

function Site() {
  const { pathname } = useLocation()
  useEffect(startSpatialNav, [])
  return (
    <>
      <ScrollToTop />
      <PageViews />
      <a href="#main" className="skip-link">Skip to content</a>
      <Navbar />
      <main id="main">
        {!hasApiKey && (
          <div className="banner" role="alert">
            <KeyRound size={18} aria-hidden="true" />
            <span>
              Missing TMDB key. Add <code>VITE_TMDB_API_KEY</code> to <code>.env.local</code> and restart the dev server.
            </span>
          </div>
        )}
        {/* Keyed by path so each page fades in on navigation. */}
        <div key={pathname} className="page-enter">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/movies" element={<Browse type="movie" />} />
          <Route path="/tv" element={<Browse type="tv" />} />
          <Route path="/search" element={<Search />} />
          <Route path="/my-list" element={<MyList />} />
          <Route path="/sports" element={<Sports />} />
          <Route path="/sports/live/:slug" element={<ChannelWatch />} />
          <Route path="/sports/:id" element={<SportsWatch />} />
          <Route path="/movie/:id" element={<Watch type="movie" />} />
          <Route path="/tv/:id" element={<Watch type="tv" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </div>
      </main>
      <footer className="footer">
        <span>Cucuflix</span>
        <span className="muted">Cucuflix is a free website to watch movies online and watch TV shows online. Metadata by TMDB. Video is served by third-party players.</span>
      </footer>
    </>
  )
}
