import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

interface RouterContextValue {
  path: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function useRouterContext() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('Router hooks must be used within BrowserRouter');
  return ctx;
}

export function useLocation() {
  return useRouterContext().path;
}

export function useNavigate() {
  return useRouterContext().navigate;
}

interface BrowserRouterProps {
  children: ReactNode;
}

export function BrowserRouter({ children }: BrowserRouterProps) {
  const [path, setPath] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    if (options?.replace) {
      window.history.replaceState({}, '', to);
    } else {
      window.history.pushState({}, '', to);
    }
    setPath(to);
  }, []);

  const value = useMemo(() => ({ path, navigate }), [path, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

interface RouteProps {
  path: string;
  element: ReactNode;
}

export function Route({ path, element }: RouteProps) {
  const current = useLocation();
  return current === path ? <>{element}</> : null;
}

interface NavigateProps {
  to: string;
  replace?: boolean;
}

export function Navigate({ to, replace }: NavigateProps) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace });
  }, [navigate, to, replace]);
  return null;
}

interface RoutesProps {
  children: ReactNode;
}

export function Routes({ children }: RoutesProps) {
  const current = useLocation();
  const routes = useMemo(
    () =>
      Children.toArray(children).filter(isValidElement) as ReactElement<RouteProps>[],
    [children],
  );

  const match = routes.find((route) => route.props.path === current);
  if (match) return <>{match.props.element}</>;

  const fallback = routes.find((route) => route.props.path === '*');
  return fallback ? <>{fallback.props.element}</> : null;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  replace?: boolean;
}

export function Link({ to, replace, onClick, children, ...props }: LinkProps) {
  const navigate = useNavigate();

  return (
    <a
      href={to}
      {...props}
      onClick={(e) => {
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        ) {
          onClick?.(e);
          return;
        }
        e.preventDefault();
        navigate(to, { replace });
        onClick?.(e);
      }}
    >
      {children}
    </a>
  );
}
