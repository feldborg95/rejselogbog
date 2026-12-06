import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { PageTitle } from '../components/Title';
import PrivacyInfo from '../components/PrivacyInfo';
import { APP_NAME } from '../components/Layout';
import { t } from '../i18n';

/** Offentlig side – kan læses før man opretter en profil */
export default function PrivacyPage() {
  return (
    <div className="page page--narrow">
      <Link to="/" className="back">
        <ArrowLeft size={16} aria-hidden="true" /> {APP_NAME}
      </Link>
      <PageTitle icon={ShieldCheck}>{t("Privatliv og dine data")}</PageTitle>
      <div className="card">
        <PrivacyInfo />
      </div>
    </div>
  );
}
