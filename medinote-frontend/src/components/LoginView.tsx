import type { AuthUser } from '../types';
import { LandingPage } from './LandingPage';

interface Props {
  onLogin: (user: AuthUser) => void;
  activeProvider: string;
}

export function LoginView({ onLogin, activeProvider }: Props) {
  return <LandingPage onLogin={onLogin} activeProvider={activeProvider} />;
}
