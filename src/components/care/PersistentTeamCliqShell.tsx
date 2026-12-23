import { Component, createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Maximize2, MessageCircle, Minimize2, RefreshCw, X } from "lucide-react";
import { auth } from "../../lib/firebase";
import { resolveCanonicalRole } from "../../lib/rbac";
import CollaborationCliqModule, { type CliqRoleMode } from "./CollaborationCliqModule";

interface TeamCliqContextValue {
  isOpen: boolean;
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  roleTag: CliqRoleMode | null;
}

const TeamCliqContext = createContext<TeamCliqContextValue>({
  isOpen: false,
  openChat: () => {},
  closeChat: () => {},
  toggleChat: () => {},
  roleTag: null,
});

export function useTeamCliq() {
  return useContext(TeamCliqContext);
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset: () => void;
}

class CliqErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "Team chat failed to connect.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 text-center space-y-4 bg-white rounded-2xl border border-[#E6EAF0] m-3">
          <p className="text-sm font-bold text-[#212E61]">Team Cliq temporarily disconnected</p>
          <p className="text-xs text-[#667085]">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: "" });
              this.props.onReset();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#212E61] text-white text-xs font-bold hover:bg-[#18224A] transition-colors"
          >
            <RefreshCw size={14} />
            <span>Reconnect Chat</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function mapUserToCliqRoleTag(user: any): CliqRoleMode | null {
  if (!user || !user.role || user.needsProfile) return null;
  const canonical = resolveCanonicalRole(user);
  switch (canonical) {
    case "SUPER_ADMIN":
      return "SUPERADMIN";
    case "STATE_COORDINATOR":
      return "COORDINATOR";
    case "RN":
      return "RN";
    case "HR":
      return "HR";
    case "HM":
      return "HM";
    case "CAREGIVER":
      return "CAREGIVER";
    case "FAMILY_CARE_MANAGER":
      return "FAMILY_CARE_MANAGER";
    case "CARE_RECIPIENT":
      return "CARE_RECIPIENT";
    default:
      return null;
  }
}

/**
 * Persistent authenticated app-shell wrapper for VACS Team Cliq.
 * Mounted once outside <Routes> so switching tabs/portals never unmounts,
 * duplicates iframes, or disconnects the active chat session.
 * Initializes ONLY after Firebase Auth token AND resolved role claims are ready.
 */
export function PersistentTeamCliqShell({
  user,
  loading,
  children,
}: {
  user: any;
  loading: boolean;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [tokenReady, setTokenReady] = useState(false);
  const [reconnectSeed, setReconnectSeed] = useState(0);

  const roleTag = !loading && user?.uid ? mapUserToCliqRoleTag(user) : null;

  useEffect(() => {
    let active = true;
    setTokenReady(false);
    if (loading || !auth.currentUser || !user?.uid || !roleTag) {
      return;
    }
    auth.currentUser
      .getIdToken()
      .then(() => {
        if (active) setTokenReady(true);
      })
      .catch(() => {
        if (active) setTokenReady(false);
      });
    return () => {
      active = false;
    };
  }, [loading, user?.uid, roleTag, reconnectSeed]);

  const showWidget = Boolean(tokenReady && roleTag && user?.uid && !user?.needsProfile);

  const openChat = useCallback(() => setIsOpen(true), []);
  const closeChat = useCallback(() => setIsOpen(false), []);
  const toggleChat = useCallback(() => setIsOpen((v) => !v), []);
  const contextValue = useMemo(
    () => ({ isOpen, openChat, closeChat, toggleChat, roleTag }),
    [isOpen, openChat, closeChat, toggleChat, roleTag]
  );

  return (
    <TeamCliqContext.Provider value={contextValue}>
      {children}

      {showWidget && roleTag && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 right-3 sm:right-4 lg:right-5 z-40 flex flex-col items-end gap-3 pointer-events-none">
          {/* Keep panel mounted (hidden via CSS when collapsed) so connections never tear down on route/tab switch */}
          <div
            className={
              isOpen
                ? isExpanded
                  ? "pointer-events-auto fixed inset-3 sm:inset-5 w-auto h-auto z-50 bg-white rounded-2xl shadow-2xl border border-[#E6EAF0] overflow-hidden flex flex-col"
                  : "pointer-events-auto w-[min(94vw,430px)] h-[min(74dvh,620px)] bg-white rounded-2xl shadow-2xl border border-[#E6EAF0] overflow-hidden flex flex-col"
                : "hidden"
            }
          >
            <div className="bg-[#212E61] text-white px-4 py-2 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <MessageCircle size={17} className="text-[#CEA663] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">VACS Team Cliq</p>
                  <p className="text-[11px] text-[#A3C7CF] truncate">Channel Role: {roleTag}</p>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setReconnectSeed((n) => n + 1)}
                  title="Reconnect Chat"
                  aria-label="Reconnect Chat"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 hover:text-white transition-colors cursor-pointer"
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded((v) => !v)}
                  title={isExpanded ? "Exit full screen" : "Expand chat"}
                  aria-label={isExpanded ? "Exit full screen" : "Expand chat"}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 hover:text-white transition-colors cursor-pointer"
                >
                  {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsExpanded(false);
                    setIsOpen(false);
                  }}
                  title="Close chat"
                  aria-label="Close chat"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-white/15 text-white/85 hover:text-white transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-2.5 sm:p-3 bg-[#F7F8FA]">
              <CliqErrorBoundary onReset={() => setReconnectSeed((n) => n + 1)}>
                <div
                  key={`${user.uid}-${roleTag}-${reconnectSeed}`}
                  className="flex-1 min-h-0 flex flex-col overflow-y-auto"
                >
                  <CollaborationCliqModule
                    user={user}
                    roleMode={roleTag}
                    compact={!isExpanded}
                    clientIdScope={
                      roleTag === "CLIENT" ||
                      roleTag === "FAMILY_CARE_MANAGER" ||
                      roleTag === "CARE_RECIPIENT"
                        ? user.uid
                        : undefined
                    }
                  />
                </div>
              </CliqErrorBoundary>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen((v) => !v)}
            className="pointer-events-auto h-12 px-4 rounded-full bg-[#212E61] hover:bg-[#19234B] text-white shadow-xl border border-[#CEA663]/50 flex items-center gap-2 text-xs font-bold transition-transform hover:scale-[1.02] cursor-pointer"
          >
            <MessageCircle size={17} className="text-[#CEA663]" />
            <span>{isOpen ? "Hide Team Cliq" : "Team Cliq"}</span>
          </button>
        </div>
      )}
    </TeamCliqContext.Provider>
  );
}

/**
 * Drop-in route component for `/cliq` pages across dashboards.
 * Opens the single persistent shell instance instead of mounting a duplicate chat connection.
 */
export function TeamCliqRouteView() {
  const { openChat, roleTag } = useTeamCliq();
  useEffect(() => {
    openChat();
  }, [openChat]);
  return (
    <div className="bg-white border border-[#E6EAF0] rounded-2xl p-8 max-w-xl mx-auto text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-[#212E61] text-[#CEA663] flex items-center justify-center mx-auto">
        <MessageCircle size={22} />
      </div>
      <h2 className="text-xl font-bold text-[#212E61]">VACS Team Cliq Is Open</h2>
      <p className="text-sm text-[#667085]">
        Your persistent chat session stays connected across tabs and dashboards
        {roleTag ? ` (Role tag: ${roleTag})` : ""}.
      </p>
      <button
        type="button"
        onClick={openChat}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#212E61] hover:bg-[#19234B] text-white text-xs font-bold transition-colors"
      >
        <MessageCircle size={15} className="text-[#CEA663]" />
        <span>Focus Team Cliq Drawer</span>
      </button>
    </div>
  );
}
