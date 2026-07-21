import CutTracker from './CutTracker'
import { BoardScreen } from './components/BoardScreen'
import { SignIn } from './components/SignIn'
import { useAuth } from './hooks/useAuth'

export default function App() {
  const auth = useAuth()

  if (auth.configured && !auth.ready) return <BoardScreen>Loading your board…</BoardScreen>
  if (auth.configured && !auth.session)
    return <SignIn signIn={auth.signIn} signUp={auth.signUp} />
  return (
    <CutTracker session={auth.session} onSignOut={auth.configured ? auth.signOut : undefined} />
  )
}
