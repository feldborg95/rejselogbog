import { Link } from 'react-router-dom';
import PrivacyInfo from '../components/PrivacyInfo';
import { APP_NAME } from '../components/Layout';

/** Offentlig side – kan læses før man opretter en profil */
export default function PrivacyPage() {
  return (
    <div className="page page--narrow">
      <Link to="/" className="back">
        ← {APP_NAME}
      </Link>
      <h1>🔒 Privatliv og dine data</h1>
      <div className="card">
        <PrivacyInfo />
      </div>
    </div>
  );
}
