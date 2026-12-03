import { Dashboard } from './pages/Dashboard';
import { useLang } from './i18n';

function App() {
  const lang = useLang();
  return (
    <div className="h-screen w-full">
      <Dashboard key={lang} />
    </div>
  );
}

export default App;