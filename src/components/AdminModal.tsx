import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquareQuote,
  PenLine,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  clearDriveAccessToken,
  DRIVE_TOKEN_CHANGED_EVENT,
  FIREBASE_CONSOLE_DB_URL,
  getDriveAccessToken,
  getDriveTokenEmail,
  PRIMARY_OWNER_EMAIL,
} from '../lib/firebase';
import { ANDROID_APK_DOWNLOAD_URL } from '../data/appAccess';
import { formatFriendlyFirestoreError, isQuotaExceededError } from '../lib/firestoreErrors';
import {
  isNativeAndroidApp,
  loadMemberProfile,
  resendMemberVerificationEmail,
  saveMemberProfile,
  setGuestModePreference,
  signOutMember,
} from '../lib/memberSyncService';
import { getSyncQueueCount } from '../utils/syncQueue';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { copyTextWithFallback, detectDeviceContext } from '../utils/deviceAndClipboard';
import { MemberAuthForm } from './MemberAuthForm';
import { LinkGuestAccountCard } from './LinkGuestAccountCard';
import {
  addAdminMember,
  ADMIN_LIMITS,
  checkIsCurrentUserAdmin,
  deleteTestimonyAdmin,
  deriveExcerpt,
  fetchAdmins,
  fetchAllTestimoniesAdmin,
  fetchAllTestimonyMetaAdmin,
  removeAdminMember,
  TESTIMONY_LIMITS,
  updateTestimonyAdmin,
  validateAdminEditInput,
  validateAdminMemberInput,
  type AdminMemberRecord,
  type TestimonyMetaRecord,
  type TestimonyRecord,
  type TestimonyStatus,
} from '../lib/testimoniesService';
import {
  fetchPrayerRequestsAdmin,
  type PrayerRequestRecord,
} from '../lib/prayerRequestsService';
import {
  fetchDevotionsAdmin,
  subscribeDevotionsAdmin,
  type DevotionRecord,
} from '../lib/devotionsService';
import {
  subscribeDevotionArchiveState,
  type DevotionArchiveStateRecord,
} from '../lib/devotionArchiveStateService';
import {
  DriveAuthExpiredError,
  syncPendingDevotionsToDrive,
} from '../lib/driveDevotionsSync';
import { buildThemeEditionMap } from '../utils/devotionMatching';
import { AdminPrayerRequestsTab } from './AdminPrayerRequestsTab';
import { AdminDevotionsTab } from './AdminDevotionsTab';
import { AdminDevotionArchivesTab } from './AdminDevotionArchivesTab';
import { AdminOverviewTab } from './AdminOverviewTab';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  onApprovedChanged: () => void;
  onOpenAppPreview?: () => void;
  isAppContext?: boolean;
}

type AdminTab = 'overview' | 'testimonies' | 'prayers' | 'devotions' | 'archives' | 'admins';
type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

function formatTimestamp(ts: { toDate: () => Date } | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function detectAppLikeMode(): boolean {
  return detectDeviceContext().isAppMode;
}

export function AdminModal({
  open,
  onClose,
  onApprovedChanged,
  onOpenAppPreview,
  isAppContext,
}: AdminModalProps) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authActionLoading, setAuthActionLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('testimonies');
  const [filter, setFilter] = useState<StatusFilter>('pending');

  const [testimonies, setTestimonies] = useState<TestimonyRecord[]>([]);
  const [testimonyMetaMap, setTestimonyMetaMap] = useState<Record<string, TestimonyMetaRecord>>({});
  const [prayerRequests, setPrayerRequests] = useState<PrayerRequestRecord[]>([]);
  const [devotions, setDevotions] = useState<DevotionRecord[]>([]);
  const [archiveState, setArchiveState] = useState<DevotionArchiveStateRecord | null>(null);
  const [pendingDevotionId, setPendingDevotionId] = useState<string | null>(null);
  const [admins, setAdmins] = useState<AdminMemberRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editExcerpt, setEditExcerpt] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);

  // Member profile state (synced to /users/{uid}/profile/main)
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [, setVerifyTick] = useState(0);
  const [apkLinkCopied, setApkLinkCopied] = useState(false);
  const [hasDriveToken, setHasDriveToken] = useState<boolean>(() => Boolean(getDriveAccessToken()));
  const bgDriveSyncingRef = useRef(false);

  useEffect(() => {
    const syncDriveToken = () => {
      setHasDriveToken(Boolean(getDriveAccessToken()));
    };
    syncDriveToken();
    window.addEventListener(DRIVE_TOKEN_CHANGED_EVENT, syncDriveToken);
    return () => window.removeEventListener(DRIVE_TOKEN_CHANGED_EVENT, syncDriveToken);
  }, []);

  // Sync Firebase Auth readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Verify admin role whenever modal opens or user changes
  useEffect(() => {
    if (!open || !authReady) return;
    if (!user) {
      setIsAdmin(false);
      setCheckingAdmin(false);
      return;
    }

    let cancelled = false;
    setCheckingAdmin(true);
    setError(null);
    setIsQuotaError(false);

    checkIsCurrentUserAdmin(user)
      .then((allowed) => {
        if (!cancelled) setIsAdmin(allowed);
      })
      .catch((err) => {
        if (!cancelled) {
          setIsAdmin(false);
          setIsQuotaError(isQuotaExceededError(err));
          setError(formatFriendlyFirestoreError(err));
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, authReady, user]);

  const populateEditor = useCallback((record: TestimonyRecord | null) => {
    setConfirmDeleteId(null);
    if (!record) {
      setSelectedId(null);
      setEditName('');
      setEditRole('');
      setEditExcerpt('');
      setEditBody('');
      setEditPhotoUrl('');
      return;
    }
    setSelectedId(record.id);
    setEditName(record.name);
    setEditRole(record.role);
    setEditExcerpt(record.excerpt);
    setEditBody(record.body);
    setEditPhotoUrl(record.photoUrl || '');
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    setError(null);
    setIsQuotaError(false);
    try {
      const [allTestimonies, metaMap, adminList, allPrayers, allDevotions] = await Promise.all([
        fetchAllTestimoniesAdmin(),
        fetchAllTestimonyMetaAdmin(),
        fetchAdmins(),
        fetchPrayerRequestsAdmin(),
        fetchDevotionsAdmin(),
      ]);
      setTestimonies(allTestimonies);
      setTestimonyMetaMap(metaMap);
      setAdmins(adminList);
      setPrayerRequests(allPrayers);
      setDevotions(allDevotions);
      setSelectedId((prev) => {
        if (prev && allTestimonies.some((t) => t.id === prev)) {
          return prev;
        }
        const firstPending = allTestimonies.find((t) => t.status === 'pending');
        return firstPending ? firstPending.id : allTestimonies[0]?.id ?? null;
      });
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !authReady || !user || !isAdmin) return;
    void loadDashboardData();
  }, [open, authReady, user, isAdmin, loadDashboardData]);

  // Live cross-admin sync for devotions & shared Drive archive state ONLY while Admin Desk is open.
  useEffect(() => {
    if (!open || !authReady || !user || !isAdmin) return;
    const unsubDevotions = subscribeDevotionsAdmin(
      (items) => {
        setDevotions(items);
      },
      (err) => {
        setIsQuotaError(isQuotaExceededError(err));
      }
    );
    const unsubArchive = subscribeDevotionArchiveState((state) => {
      setArchiveState(state);
    });
    return () => {
      unsubDevotions();
      unsubArchive();
    };
  }, [open, authReady, user, isAdmin]);

  // Automatically upload pending devotions (e.g. newly arrived from another admin or saved before connecting)
  // whenever Drive is connected in this session — without requiring a manual Auto-Upload button press.
  useEffect(() => {
    if (!open || !authReady || !user || !isAdmin || !hasDriveToken || isNativeAndroidApp()) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return;
    }
    if (bgDriveSyncingRef.current) {
      return;
    }
    const pendingItems = devotions.filter(
      (d) =>
        !(d.driveSyncStatus === 'synced' && d.driveFileId) &&
        d.driveSyncStatus !== 'failed'
    );
    if (pendingItems.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      const token = getDriveAccessToken();
      if (!token || bgDriveSyncingRef.current) return;
      bgDriveSyncingRef.current = true;
      const editionMap = buildThemeEditionMap(devotions);
      void syncPendingDevotionsToDrive({
        token,
        devotions: pendingItems,
        editionMap,
        driveEmail: getDriveTokenEmail(),
        callerEmail: user.email || '',
        sharedArchiveState: archiveState,
        onlyPendingWithoutErrors: true,
      })
        .catch((err) => {
          if (err instanceof DriveAuthExpiredError) {
            clearDriveAccessToken();
          }
        })
        .finally(() => {
          bgDriveSyncingRef.current = false;
        });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [open, authReady, user, isAdmin, hasDriveToken, devotions, archiveState]);

  // Load personal profile for signed-in non-admin member
  useEffect(() => {
    if (!open || !authReady || !user || isAdmin) return;
    let cancelled = false;
    setProfileNotice(null);
    setProfileError(null);
    setVerifyNotice(null);
    setProfileName(user.displayName || '');
    loadMemberProfile(user.uid)
      .then((profile) => {
        if (cancelled) return;
        if (profile) {
          setProfileName(profile.displayName || user.displayName || '');
          setProfilePhone(profile.phone || '');
        }
      })
      .catch(() => {
        // Silently fall back to Firebase Auth displayName
      });
    return () => {
      cancelled = true;
    };
  }, [open, authReady, user, isAdmin]);

  // Keep editor synced when selectedId changes
  useEffect(() => {
    if (!selectedId) {
      populateEditor(null);
      return;
    }
    const found = testimonies.find((item) => item.id === selectedId) ?? null;
    populateEditor(found);
  }, [selectedId, testimonies, populateEditor]);

  // Lock body scroll & Escape handler
  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyAction) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busyAction, onClose]);

  if (!open) return null;

  const selectedRecord = testimonies.find((item) => item.id === selectedId) ?? null;

  const counts = {
    pending: testimonies.filter((t) => t.status === 'pending').length,
    approved: testimonies.filter((t) => t.status === 'approved').length,
    rejected: testimonies.filter((t) => t.status === 'rejected').length,
    all: testimonies.length,
  };

  const filteredTestimonies =
    filter === 'all' ? testimonies : testimonies.filter((t) => t.status === filter);

  const isAppLike = isAppContext ?? detectAppLikeMode();

  const navigateFromAccount = (hash: string) => {
    window.location.hash = hash;
    onClose();
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !user.email || profileSaving) return;
    setProfileSaving(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      const saved = await saveMemberProfile(user.uid, {
        displayName: profileName,
        email: user.email,
        phone: profilePhone,
      });
      setProfileName(saved.displayName);
      setProfilePhone(saved.phone);
      setProfileNotice('Your profile has been saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : formatFriendlyFirestoreError(err));
    } finally {
      setProfileSaving(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user || verifyBusy) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    setProfileError(null);
    try {
      await resendMemberVerificationEmail(user);
      setVerifyNotice('Verification link sent! Please check your inbox and spam folder.');
    } catch {
      setProfileError('Could not send verification email right now. Please try again shortly.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!user || verifyBusy) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await user.reload();
      setUser(auth.currentUser);
      setVerifyTick((t) => t + 1);
      if (auth.currentUser?.emailVerified) {
        setVerifyNotice('Your email is now verified. Thank you!');
      } else {
        setVerifyNotice('Still waiting for verification. Tap the link in your email first.');
      }
    } catch {
      setProfileError('Could not refresh account status right now.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSignOut = async () => {
    const pending = getSyncQueueCount();
    if (pending > 0 && !notice?.includes('waiting to sync')) {
      setNotice(
        `${pending} item${pending === 1 ? '' : 's'} waiting to sync locally. Reconnect first, or tap Sign Out again to leave them safely on this device.`
      );
      return;
    }
    setAuthActionLoading(true);
    setError(null);
    setNotice(null);
    try {
      await signOutMember();
      clearDriveAccessToken();
      setTestimonies([]);
      setPrayerRequests([]);
      setDevotions([]);
      setPendingDevotionId(null);
      setAdmins([]);
      setIsAdmin(false);
      setProfileName('');
      setProfilePhone('');
      setProfileNotice(null);
      setProfileError(null);
      setVerifyNotice(null);
      populateEditor(null);
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleSaveStatus = async (targetStatus: TestimonyStatus, successMessage: string) => {
    if (!selectedRecord || !user?.email || busyAction) return;

    const payload = {
      name: editName,
      role: editRole,
      excerpt: editExcerpt,
      body: editBody,
      photoUrl: editPhotoUrl,
      status: targetStatus,
    };

    const validationError = validateAdminEditInput(payload);
    if (validationError) {
      setError(validationError);
      setNotice(null);
      return;
    }

    setBusyAction(true);
    setError(null);
    setNotice(null);
    setIsQuotaError(false);

    try {
      await updateTestimonyAdmin(selectedRecord.id, payload, user.email, selectedRecord.status);
      await loadDashboardData();
      onApprovedChanged();
      setNotice(successMessage);
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteTestimony = async (id: string) => {
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setIsQuotaError(false);

    try {
      await deleteTestimonyAdmin(id);
      setConfirmDeleteId(null);
      setSelectedId(null);
      await loadDashboardData();
      onApprovedChanged();
      setNotice('Testimony permanently deleted.');
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddAdmin = async (event: FormEvent) => {
    event.preventDefault();
    if (!user?.email || busyAction) return;

    const validationError = validateAdminMemberInput(newAdminEmail, newAdminName);
    if (validationError) {
      setError(validationError);
      setNotice(null);
      return;
    }

    setBusyAction(true);
    setError(null);
    setNotice(null);
    setIsQuotaError(false);

    try {
      await addAdminMember(newAdminEmail, newAdminName, user.email);
      setNotice(`Admin access granted to ${newAdminEmail.trim().toLowerCase()}.`);
      setNewAdminEmail('');
      setNewAdminName('');
      const refreshedAdmins = await fetchAdmins();
      setAdmins(refreshedAdmins);
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    if (busyAction) return;
    setBusyAction(true);
    setError(null);
    setNotice(null);
    setIsQuotaError(false);

    try {
      await removeAdminMember(email);
      setConfirmRemoveEmail(null);
      setNotice(`Removed admin access for ${email}.`);
      const refreshedAdmins = await fetchAdmins();
      setAdmins(refreshedAdmins);
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const statusTagStyles = (status: TestimonyStatus) => {
    if (status === 'approved') {
      return 'border-[#3F6212]/40 text-[#365314] bg-[#ECFCCB]/60';
    }
    if (status === 'rejected') {
      return 'border-[#9A3412]/35 text-[#7C2D12] bg-[#FFEDD5]/60';
    }
    return 'border-[#7F5E10]/40 text-[#7F5E10] bg-[#FEF3C7]/50';
  };

  const newPrayerCount = prayerRequests.filter((p) => p.status === 'new').length;

  const adminNavItems: Array<{
    id: AdminTab;
    label: string;
    mobileLabel: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: LayoutDashboard },
    {
      id: 'testimonies',
      label: 'Testimonies',
      mobileLabel: 'Testimony',
      icon: MessageSquareQuote,
      badge: counts.pending,
    },
    {
      id: 'prayers',
      label: 'Prayer Requests',
      mobileLabel: 'Prayers',
      icon: HeartHandshake,
      badge: newPrayerCount,
    },
    {
      id: 'devotions',
      label: 'Devotions',
      mobileLabel: 'Devotions',
      icon: BookOpen,
      badge: devotions.length,
    },
    { id: 'archives', label: 'Archives', mobileLabel: 'Archives', icon: Archive },
    {
      id: 'admins',
      label: 'Admin Team',
      mobileLabel: 'Team',
      icon: Users,
      badge: admins.length + 1,
    },
  ];

  const activeNavItem = adminNavItems.find((item) => item.id === tab) ?? adminNavItems[0];

  const selectAdminTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    setError(null);
    setNotice(null);
  };

  if (authReady && !checkingAdmin && user && isAdmin) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-desk-title"
        className="fixed inset-0 z-50 bg-[#FAF8F3] text-[#1C1917] flex overflow-hidden"
      >
        {/* Desktop Left Navigation Rail (matches Bible Reader layout) */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#F3EFE6] border-r border-[#DFD7C8] text-[#1C1917]">
          <div className="px-4 h-16 flex items-center justify-between border-b border-[#DFD7C8]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#070705] border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm tracking-[0.06em] truncate">Admin Desk</p>
                <p className="text-[10px] tracking-[0.12em] uppercase text-[#7F5E10] truncate">
                  GA Fellowship
                </p>
              </div>
            </div>
          </div>

          <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busyAction}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-sm text-[#6B6257] hover:text-[#7F5E10] hover:bg-[#E9E2D4] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Back to Home</span>
            </button>

            <div className="my-2 border-t border-[#DFD7C8]" />

            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectAdminTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm rounded-sm transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                      : 'text-[#4A443D] hover:bg-[#E9E2D4]'
                  }`}
                >
                  <span className="inline-flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-[#7F5E10]'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        active ? 'text-[#EED486]' : 'text-[#6B6257]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#DFD7C8] space-y-2.5 bg-[#EFEAE0]">
            <p className="text-[11px] text-[#575049] truncate px-1" title={user.email ?? undefined}>
              {user.email}
            </p>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authActionLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[#C9C0B0] bg-[#FAF8F3] text-[#1C1917] hover:border-[#1C1917] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Admin Workspace Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Sanctuary Bar */}
          <header className="sticky top-0 z-30 bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25 shrink-0">
            <div className="h-16 px-4 sm:px-7 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busyAction}
                  aria-label="Back to fellowship home"
                  className="lg:hidden inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full bg-[#1C1A15] border border-[#D4AF37]/40 text-[#EED486] hover:text-white text-xs cursor-pointer shrink-0 touch-manipulation disabled:opacity-50"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Home</span>
                </button>
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="hidden lg:block w-5 h-5 text-[#D4AF37] shrink-0" />
                  <div className="min-w-0">
                    <p className="hidden sm:block text-[10px] tracking-[0.16em] uppercase text-[#D4AF37]">
                      Admin Desk
                    </p>
                    <h2
                      id="admin-desk-title"
                      className="font-display text-base sm:text-lg tracking-[0.04em] text-[#FAF5E9] truncate"
                    >
                      {activeNavItem.label}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                {onOpenAppPreview && (
                  <button
                    type="button"
                    onClick={onOpenAppPreview}
                    disabled={busyAction}
                    className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full bg-[#1C1A15] border border-[#D4AF37]/45 hover:border-[#EED486] text-xs text-[#EED486] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">App Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadDashboardData()}
                  disabled={loadingData || busyAction}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#1C1A15] border border-[#3A3429] hover:border-[#D4AF37]/60 text-xs text-[#EED486] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authActionLoading}
                  aria-label="Sign out"
                  className="lg:hidden inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white text-xs transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  disabled={busyAction}
                  aria-label="Close admin desk"
                  className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#D4AF37]/45 text-[#EED486] hover:bg-[#D4AF37]/15 text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </button>
              </div>
            </div>
          </header>

          {/* Scrollable Active Section Content */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden pb-24 lg:pb-8">
            <div className="max-w-6xl mx-auto w-full min-w-0">
              {/* Alerts */}
              {(error || notice) && (
                <div className="px-3.5 sm:px-7 pt-4">
                  {error && (
                    <div
                      role="alert"
                      className="border border-[#9A3412]/35 bg-[#FFF7ED] px-3.5 sm:px-4 py-3 text-xs sm:text-sm leading-relaxed text-[#7C2D12] break-words"
                    >
                      <p>{error}</p>
                      {isQuotaError && (
                        <a
                          href={FIREBASE_CONSOLE_DB_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-block underline text-xs text-[#9A3412]"
                        >
                          Open database usage in Firebase Console
                        </a>
                      )}
                    </div>
                  )}
                  {!error && notice && (
                    <div
                      role="status"
                      className="border border-[#3F6212]/30 bg-[#ECFCCB]/60 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm leading-relaxed text-[#365314] flex items-start gap-2 break-words"
                    >
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="min-w-0 flex-1">{notice}</span>
                    </div>
                  )}
                </div>
              )}
              {/* Active Admin Section Content */}

              {/* Tab 0: At-a-Glance Overview & One-Tap WhatsApp Bulletin */}
              {tab === 'overview' && (
                <AdminOverviewTab
                  testimonies={testimonies}
                  prayerRequests={prayerRequests}
                  devotions={devotions}
                  adminCount={admins.length + 1}
                  onOpenTab={(nextTab) => {
                    setTab(nextTab);
                    setError(null);
                    setNotice(null);
                  }}
                />
              )}

              {/* Tab 1: Testimonies Moderation */}
              {tab === 'testimonies' && (
                <div className="p-5 sm:p-7 flex-1">
                  {/* Filter bar */}
                  <div className="flex flex-wrap items-center gap-2 pb-5 border-b border-[#E4DDD0]">
                    {(
                      [
                        { id: 'pending', label: `Pending (${counts.pending})` },
                        { id: 'approved', label: `Approved (${counts.approved})` },
                        { id: 'rejected', label: `Rejected (${counts.rejected})` },
                        { id: 'all', label: `All (${counts.all})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFilter(opt.id);
                          setConfirmDeleteId(null);
                        }}
                        className={`px-3 py-1.5 text-xs tracking-[0.04em] transition-colors cursor-pointer ${
                          filter === opt.id
                            ? 'bg-[#1C1917] text-[#FAF8F3] font-medium'
                            : 'border border-[#D9D1C2] text-[#575049] hover:text-[#1C1917] hover:border-[#7F5E10]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {loadingData && testimonies.length === 0 ? (
                    <div className="py-16 text-center text-[#575049]">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#7F5E10]" />
                      <p className="mt-3 text-sm">Loading testimonies...</p>
                    </div>
                  ) : filteredTestimonies.length === 0 ? (
                    <div className="py-16 text-center text-[#6B6257]">
                      <p className="font-display text-lg text-[#1C1917]">
                        No {filter === 'all' ? '' : `${filter} `}testimonies
                      </p>
                      <p className="mt-2 text-sm">
                        {filter === 'pending'
                          ? 'Everything submitted has been reviewed. New submissions will appear here privately.'
                          : 'Switch filter tabs to view other submissions.'}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                      {/* Queue list */}
                      <div className="lg:col-span-4 border border-[#D9D1C2] divide-y divide-[#E4DDD0] bg-white max-h-[520px] overflow-y-auto">
                        {filteredTestimonies.map((item) => {
                          const isSelected = item.id === selectedId;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedId(item.id);
                                setError(null);
                                setNotice(null);
                              }}
                              className={`w-full text-left p-4 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#F3EFE6] border-b border-[#D9D1C2]'
                                  : 'hover:bg-[#FAF8F3]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-display text-sm text-[#1C1917] font-medium truncate">
                                  {item.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] border shrink-0 ${statusTagStyles(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#6B6257] truncate">{item.role}</p>
                              <p className="mt-2 text-xs text-[#4A443D] line-clamp-2 leading-relaxed">
                                {item.body}
                              </p>
                              <p className="mt-2 text-[11px] text-[#8B8174]">
                                {formatTimestamp(item.createdAt)}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Editor pane */}
                      <div className="lg:col-span-8">
                        {!selectedRecord ? (
                          <div className="border border-dashed border-[#D9D1C2] p-10 text-center text-sm text-[#6B6257]">
                            Select a testimony from the list to review, edit, or approve it.
                          </div>
                        ) : (
                          <div className="border border-[#D9D1C2] bg-white p-5 sm:p-6 space-y-5">
                            <div className="pb-4 border-b border-[#E4DDD0] flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] border ${statusTagStyles(
                                      selectedRecord.status
                                    )}`}
                                  >
                                    {selectedRecord.status}
                                  </span>
                                  <span className="text-xs text-[#6B6257]">
                                    Submitted {formatTimestamp(selectedRecord.createdAt)}
                                  </span>
                                </div>
                                {selectedRecord.approvedBy && (
                                  <p className="mt-1.5 text-xs text-[#575049]">
                                    Last approved by{' '}
                                    <span className="font-medium text-[#1C1917]">
                                      {selectedRecord.approvedBy}
                                    </span>
                                    {selectedRecord.approvedAt
                                      ? ` on ${formatTimestamp(selectedRecord.approvedAt)}`
                                      : ''}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Private admin-only submission details */}
                            {testimonyMetaMap[selectedRecord.id] && (() => {
                              const meta = testimonyMetaMap[selectedRecord.id];
                              const waDigits = meta.phone ? meta.phone.replace(/[^\d]/g, '') : '';
                              return (
                                <div className="bg-[#FAF8F3] border border-[#E4DDD0] p-4 space-y-4 text-xs">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                      <span className="block uppercase tracking-[0.08em] text-[#7A7063]">
                                        Age (Private)
                                      </span>
                                      <span className="mt-1 block text-sm font-medium text-[#1C1917] tabular-nums">
                                        {meta.age}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="block uppercase tracking-[0.08em] text-[#7A7063]">
                                        How They Heard
                                      </span>
                                      <span className="mt-1 block text-sm text-[#1C1917]">
                                        {meta.howHeard}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="block uppercase tracking-[0.08em] text-[#7A7063]">
                                        Brought By
                                      </span>
                                      <span className="mt-1 block text-sm text-[#1C1917]">
                                        {meta.invitedBy}
                                      </span>
                                    </div>
                                  </div>

                                  {(meta.phone || meta.email) && (
                                    <div className="pt-3 border-t border-[#E4DDD0] grid grid-cols-1 sm:grid-cols-2 gap-4">
                                      <div>
                                        <span className="block uppercase tracking-[0.08em] text-[#7A7063]">
                                          Phone (Private Outreach)
                                        </span>
                                        {meta.phone ? (
                                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <a
                                              href={`tel:${meta.phone.replace(/[^\d+]/g, '')}`}
                                              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1C1917] hover:text-[#7F5E10] tabular-nums"
                                            >
                                              <Phone className="w-3.5 h-3.5 text-[#7F5E10]" />
                                              {meta.phone}
                                            </a>
                                            {waDigits.length >= 7 && (
                                              <a
                                                href={`https://wa.me/${waDigits}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.06em] text-[#3F6212] hover:underline"
                                              >
                                                <MessageCircle className="w-3 h-3" />
                                                WhatsApp
                                              </a>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="mt-1 block text-sm text-[#8B8174]">
                                            Not provided
                                          </span>
                                        )}
                                      </div>
                                      <div>
                                        <span className="block uppercase tracking-[0.08em] text-[#7A7063]">
                                          Email (Private Outreach)
                                        </span>
                                        {meta.email ? (
                                          <a
                                            href={`mailto:${meta.email}`}
                                            className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[#1C1917] hover:text-[#7F5E10] break-all"
                                          >
                                            <Mail className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />
                                            {meta.email}
                                          </a>
                                        ) : (
                                          <span className="mt-1 block text-sm text-[#8B8174]">
                                            Not provided
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Optional submitted photo preview */}
                            {editPhotoUrl && (
                              <div className="flex items-center justify-between gap-4 border border-[#E4DDD0] bg-[#FAF8F3] p-3.5">
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <img
                                    src={editPhotoUrl}
                                    alt={editName || 'Member portrait'}
                                    className="w-16 h-16 object-cover border border-[#D4AF37]/45 shrink-0"
                                  />
                                  <div className="text-xs text-[#575049]">
                                    <p className="font-medium text-[#1C1917]">Attached Photo</p>
                                    <p className="mt-0.5">
                                      Shown publicly only when this testimony is approved.
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => setEditPhotoUrl('')}
                                  className="px-3 py-1.5 text-xs border border-[#D9D1C2] text-[#7C2D12] hover:bg-[#FFEDD5]/60 transition-colors cursor-pointer shrink-0"
                                >
                                  Remove Photo
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label
                                  htmlFor="admin-edit-name"
                                  className="block text-[11px] uppercase tracking-[0.1em] text-[#575049] mb-1.5"
                                >
                                  Display Name
                                </label>
                                <input
                                  id="admin-edit-name"
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  maxLength={TESTIMONY_LIMITS.NAME_MAX}
                                  disabled={busyAction}
                                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="admin-edit-role"
                                  className="block text-[11px] uppercase tracking-[0.1em] text-[#575049] mb-1.5"
                                >
                                  Role / Relation
                                </label>
                                <input
                                  id="admin-edit-role"
                                  type="text"
                                  value={editRole}
                                  onChange={(e) => setEditRole(e.target.value)}
                                  maxLength={TESTIMONY_LIMITS.ROLE_MAX}
                                  disabled={busyAction}
                                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                                />
                              </div>
                            </div>

                            <div>
                              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                                <label
                                  htmlFor="admin-edit-excerpt"
                                  className="block text-[11px] uppercase tracking-[0.1em] text-[#575049]"
                                >
                                  Highlight Quote (Optional)
                                </label>
                                <span className="text-[11px] tabular-nums text-[#7A7063]">
                                  {editExcerpt.length} / {TESTIMONY_LIMITS.EXCERPT_MAX}
                                </span>
                              </div>
                              <input
                                id="admin-edit-excerpt"
                                type="text"
                                value={editExcerpt}
                                onChange={(e) => setEditExcerpt(e.target.value)}
                                maxLength={TESTIMONY_LIMITS.EXCERPT_MAX}
                                placeholder={deriveExcerpt(editBody)}
                                disabled={busyAction}
                                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm italic text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10]"
                              />
                              <p className="mt-1 text-[11px] text-[#7A7063]">
                                Shown in the left column beside the testimony. Leave blank to use
                                the opening sentence automatically.
                              </p>
                            </div>

                            <div>
                              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                                <label
                                  htmlFor="admin-edit-body"
                                  className="block text-[11px] uppercase tracking-[0.1em] text-[#575049]"
                                >
                                  Full Testimony
                                </label>
                                <span className="text-[11px] tabular-nums text-[#7A7063]">
                                  {editBody.trim().length} / {TESTIMONY_LIMITS.BODY_MAX}
                                </span>
                              </div>
                              <textarea
                                id="admin-edit-body"
                                value={editBody}
                                onChange={(e) => setEditBody(e.target.value)}
                                maxLength={TESTIMONY_LIMITS.BODY_MAX}
                                rows={8}
                                disabled={busyAction}
                                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2.5 text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
                              />
                            </div>

                            {/* Action bar */}
                            <div className="pt-4 border-t border-[#E4DDD0] flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() =>
                                    void handleSaveStatus(
                                      'approved',
                                      'Saved and approved. This testimony is now live on the website.'
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium tracking-[0.05em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  {busyAction ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  {selectedRecord.status === 'approved'
                                    ? 'Save & Keep Live'
                                    : 'Save & Approve'}
                                </button>

                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() =>
                                    void handleSaveStatus(
                                      selectedRecord.status,
                                      'Changes saved.'
                                    )
                                  }
                                  className="px-3.5 py-2 text-xs border border-[#C9C0B0] text-[#3B352E] hover:border-[#7F5E10] hover:text-[#1C1917] transition-colors cursor-pointer disabled:opacity-60"
                                >
                                  Save Edits
                                </button>

                                {selectedRecord.status !== 'pending' && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleSaveStatus(
                                        'pending',
                                        'Moved back to pending. It is now hidden from viewers.'
                                      )
                                    }
                                    className="px-3.5 py-2 text-xs border border-[#D9D1C2] text-[#6B6257] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer disabled:opacity-60"
                                  >
                                    Hide / Pending
                                  </button>
                                )}

                                {selectedRecord.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() =>
                                      void handleSaveStatus(
                                        'rejected',
                                        'Testimony rejected and hidden from public viewers.'
                                      )
                                    }
                                    className="px-3.5 py-2 text-xs border border-[#9A3412]/30 text-[#7C2D12] hover:bg-[#FFEDD5]/60 transition-colors cursor-pointer disabled:opacity-60"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>

                              <div>
                                {confirmDeleteId === selectedRecord.id ? (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={() => void handleDeleteTestimony(selectedRecord.id)}
                                      className="px-3 py-1.5 text-xs bg-[#991B1B] text-white hover:bg-[#7F1D1D] transition-colors cursor-pointer"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2.5 py-1.5 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() => setConfirmDeleteId(selectedRecord.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#7C2D12] hover:text-[#991B1B] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Private Prayer Requests */}
              {tab === 'prayers' && (
                <AdminPrayerRequestsTab
                  requests={prayerRequests}
                  onRefresh={loadDashboardData}
                  onNotice={setNotice}
                  onError={setError}
                  busyAction={busyAction}
                  setBusyAction={setBusyAction}
                />
              )}

              {/* Tab 3: Private Devotions Library (Admins Only) */}
              {tab === 'devotions' && (
                <AdminDevotionsTab
                  devotions={devotions}
                  archiveState={archiveState}
                  callerEmail={user?.email ?? ''}
                  onRefresh={loadDashboardData}
                  onNotice={setNotice}
                  onError={setError}
                  busyAction={busyAction}
                  setBusyAction={setBusyAction}
                  externalSelectId={pendingDevotionId}
                  onExternalSelectConsumed={() => setPendingDevotionId(null)}
                />
              )}

              {/* Tab 4: Private Year & Month Clusters + Google Drive Sync (Admins Only) */}
              {tab === 'archives' && (
                <AdminDevotionArchivesTab
                  devotions={devotions}
                  admins={admins}
                  archiveState={archiveState}
                  callerEmail={user?.email ?? ''}
                  onOpenDevotion={(devotionId) => {
                    setPendingDevotionId(devotionId);
                    setTab('devotions');
                    setError(null);
                    setNotice(null);
                  }}
                  onOpenAdminTeam={() => {
                    setTab('admins');
                    setError(null);
                    setNotice(null);
                  }}
                  onNotice={setNotice}
                  onError={setError}
                  busyAction={busyAction}
                  setBusyAction={setBusyAction}
                />
              )}

              {/* Tab 4: Admin Team & Continuity */}
              {tab === 'admins' && (
                <div className="p-5 sm:p-7 max-w-3xl space-y-8">
                  <div>
                    <h3 className="font-display text-xl tracking-[0.03em] text-[#1C1917]">
                      Authorized Administrators
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#575049]">
                      Grant admin access to trusted fellowship leaders using their Google email
                      address. Every admin listed here can edit, approve, and remove testimonies —
                      and add or remove other admins — so the ministry continues smoothly even if
                      one person loses access to their account.
                    </p>
                  </div>

                  {/* Add Co-Admin Form */}
                  <form
                    onSubmit={handleAddAdmin}
                    className="border border-[#D9D1C2] bg-white p-5 space-y-4"
                    noValidate
                  >
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-[#7F5E10]">
                      <UserPlus className="w-4 h-4" />
                      Grant Access to a Co-Admin
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="new-admin-email"
                          className="block text-[11px] uppercase tracking-[0.1em] text-[#575049] mb-1.5"
                        >
                          Google Email Address
                        </label>
                        <input
                          id="new-admin-email"
                          type="email"
                          value={newAdminEmail}
                          onChange={(e) => setNewAdminEmail(e.target.value)}
                          maxLength={ADMIN_LIMITS.EMAIL_MAX}
                          placeholder="leader@gmail.com"
                          disabled={busyAction}
                          className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="new-admin-name"
                          className="block text-[11px] uppercase tracking-[0.1em] text-[#575049] mb-1.5"
                        >
                          Name / Title
                        </label>
                        <input
                          id="new-admin-name"
                          type="text"
                          value={newAdminName}
                          onChange={(e) => setNewAdminName(e.target.value)}
                          maxLength={ADMIN_LIMITS.DISPLAY_NAME_MAX}
                          placeholder="e.g. Minister Joel Mugalya"
                          disabled={busyAction}
                          className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-[#6B6257]">
                        They can sign in right away using Google Sign-In once added.
                      </p>
                      <button
                        type="submit"
                        disabled={busyAction}
                        className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium tracking-[0.06em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyAction ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                        Add Admin
                      </button>
                    </div>
                  </form>

                  {/* Admin Roster */}
                  <div className="border border-[#D9D1C2] bg-white divide-y divide-[#E4DDD0]">
                    {/* Primary Owner Row */}
                    <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-display text-sm text-[#1C1917]">
                          Primary Owner Account
                        </p>
                        <p className="mt-0.5 text-xs text-[#575049]">{PRIMARY_OWNER_EMAIL}</p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] border border-[#7F5E10]/40 text-[#7F5E10] bg-[#FEF3C7]/40">
                        Primary Owner
                      </span>
                    </div>

                    {/* Delegated Admins */}
                    {admins.length === 0 ? (
                      <div className="p-5 text-sm text-[#6B6257]">
                        No co-admins added yet. Add at least one trusted leader above so access is
                        never tied to a single account.
                      </div>
                    ) : (
                      admins.map((member) => (
                        <div
                          key={member.email}
                          className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-sm text-[#1C1917]">
                              {member.displayName}
                            </p>
                            <p className="mt-0.5 text-xs text-[#575049] truncate">{member.email}</p>
                            <p className="mt-1 text-[11px] text-[#8B8174]">
                              Added by {member.addedBy}
                              {member.createdAt ? ` · ${formatTimestamp(member.createdAt)}` : ''}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {confirmRemoveEmail === member.email ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => void handleRemoveAdmin(member.email)}
                                  className="px-3 py-1.5 text-xs bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer"
                                >
                                  Confirm Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveEmail(null)}
                                  className="px-2 py-1.5 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => setConfirmRemoveEmail(member.email)}
                                className="px-3 py-1.5 text-xs border border-[#D9D1C2] text-[#7C2D12] hover:bg-[#FFEDD5]/60 transition-colors cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Admin-Only Android APK Download Section (Website Admin Desk Only) */}
              {!isAppLike && (
              <section
                aria-labelledby="admin-apk-download-heading"
                className="px-4 sm:px-7 pt-6 pb-8 mt-6 border-t border-[#DFD7C8]"
              >
                <div className="bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-[#1C1A15] border border-[#D4AF37]/50 flex items-center justify-center shrink-0 mt-0.5">
                      <Smartphone className="w-5 h-5 text-[#D4AF37]" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#D4AF37]">
                        Admin Only · Android Release
                      </p>
                      <h3
                        id="admin-apk-download-heading"
                        className="font-display text-lg tracking-[0.04em] text-[#FAF5E9]"
                      >
                        GA Fellowship Android APK
                      </h3>
                      <p className="text-xs leading-relaxed text-[#CFC7B6] max-w-xl">
                        Download the latest signed <span className="text-[#FAF5E9]">GA-Fellowship.apk</span>{' '}
                        release (<span className="font-mono text-[11px] text-[#EED486]">org.greatawakeningfellowship.app</span>).
                        Visible exclusively inside the Website Admin Desk. Install updates directly
                        over the existing app — users never need to uninstall first to keep saved
                        offline Bibles, notes, and highlights intact.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <a
                      href={ANDROID_APK_DOWNLOAD_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold tracking-[0.06em] uppercase bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download APK</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextWithFallback(ANDROID_APK_DOWNLOAD_URL).then((ok) => {
                          if (!ok) return;
                          setApkLinkCopied(true);
                          window.setTimeout(() => setApkLinkCopied(false), 2400);
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border border-[#D4AF37]/45 text-[#EED486] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {apkLinkCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </section>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated Mobile / Tablet Bottom Admin Navigation Bar (matches Bible Reader) */}
        <nav
          aria-label="Admin sections bottom navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#070705]/98 border-t border-[#D4AF37]/30 backdrop-blur-md pb-[max(0.35rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-6 h-14 max-w-lg mx-auto">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectAdminTab(item.id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors cursor-pointer touch-manipulation ${
                    active ? 'text-[#EED486] font-medium' : 'text-[#9E9484]'
                  }`}
                >
                  <div className="relative">
                    <Icon className={`w-4 h-4 ${active ? 'text-[#D4AF37]' : ''}`} />
                    {item.badge !== undefined &&
                      item.badge > 0 &&
                      (item.id === 'testimonies' || item.id === 'prayers') && (
                        <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#D4AF37] text-[#070705] text-[9px] font-bold flex items-center justify-center tabular-nums">
                          {item.badge > 9 ? '9+' : item.badge}
                        </span>
                      )}
                  </div>
                  <span className="truncate max-w-full px-0.5">{item.mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#070705]/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-desk-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busyAction) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/40 shadow-2xl overflow-hidden">
        {/* Top dark sanctuary bar */}
        <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 sm:px-7 py-4 border-b border-[#D4AF37]/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <UserRound className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.16em] text-[#D4AF37] uppercase">
                The Great Awakening Fellowship
              </p>
              <h2
                id="admin-desk-title"
                className="font-display text-lg sm:text-xl tracking-[0.04em] text-[#FAF5E9] truncate"
              >
                {user ? 'Fellowship Account' : 'Sign In'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 ml-auto">
            {user && (
              <div className="hidden sm:flex items-center gap-3 text-xs text-[#CFC7B6]">
                <span className="truncate max-w-[200px]" title={user.email ?? undefined}>
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authActionLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={busyAction}
              aria-label="Close account panel"
              className="p-1.5 text-[#CFC7B6] hover:text-[#FAF5E9] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {!authReady || checkingAdmin ? (
            <div className="py-20 px-6 flex flex-col items-center justify-center text-center text-[#575049]">
              <Loader2 className="w-6 h-6 animate-spin text-[#7F5E10]" />
              <p className="mt-3 text-sm">Loading your account...</p>
            </div>
          ) : !user ? (
            <div className="py-10 sm:py-12 px-5 sm:px-10 max-w-md mx-auto text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-[#F3EFE6] border border-[#D4AF37]/45 flex items-center justify-center text-[#7F5E10] mb-4">
                <UserRound className="w-5 h-5" />
              </div>
              <h3 className="font-display text-2xl tracking-[0.04em] text-[#1C1917]">
                Fellowship Account
              </h3>
              <p className="mt-2 mb-6 text-sm leading-relaxed text-[#575049]">
                Sign in or create your free account to keep your profile, Bible notes, highlights,
                and prayer records safely synced across your devices.
              </p>

              <MemberAuthForm
                onContinueGuest={() => {
                  setGuestModePreference(true);
                  onClose();
                }}
              />
            </div>
          ) : (
            <div className="p-5 sm:p-7 space-y-6">
              {/* Member Identity Header */}
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E4DDD0]">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-full bg-[#0B0A08] border border-[#D4AF37]/50 text-[#EED486] flex items-center justify-center font-display text-lg shrink-0">
                    {(profileName || user.displayName || user.email || 'M')
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg sm:text-xl tracking-[0.03em] text-[#1C1917] truncate">
                      {profileName || user.displayName || 'Fellowship Member'}
                    </h3>
                    <p className="text-xs text-[#575049] truncate flex items-center gap-1.5 mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />
                      <span className="truncate">{user.email}</span>
                    </p>
                  </div>
                </div>

                {user.emailVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] shrink-0">
                    <Check className="w-3 h-3" />
                    Verified
                  </span>
                )}
              </div>

              {/* Guest Linking Provision (when signed in anonymously) */}
              {user.isAnonymous && (
                <LinkGuestAccountCard
                  user={user}
                  onLinked={(linkedUser) => {
                    setUser(linkedUser);
                    setProfileNotice(
                      `Linked to ${linkedUser.email || 'your account'}. All saved notes, highlights, and progress remain intact.`
                    );
                  }}
                />
              )}

              {/* Email Verification Notice (for unverified email/password accounts) */}
              {!user.isAnonymous && !user.emailVerified && (
                <div className="p-4 bg-[#FFFBEB] border border-[#FCD34D] space-y-2.5">
                  <p className="text-xs leading-relaxed text-[#78350F]">
                    Your email address is not verified yet. Please check your inbox for the
                    verification link to finish securing your account.
                  </p>
                  {verifyNotice && (
                    <p className="text-xs font-medium text-[#065F46]">{verifyNotice}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleResendVerification()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322C25] disabled:opacity-60 cursor-pointer"
                    >
                      {verifyBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Mail className="w-3.5 h-3.5 text-[#EED486]" />
                      )}
                      <span>Resend Link</span>
                    </button>
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={() => void handleRefreshVerification()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D9D1C2] bg-white text-[#1C1917] hover:border-[#7F5E10] disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
                      <span>I’ve Verified</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Profile Edit Form */}
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="member-profile-name"
                    className="block text-[11px] font-semibold tracking-[0.12em] uppercase text-[#575049]"
                  >
                    Display Name
                  </label>
                  <input
                    id="member-profile-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Your name"
                    maxLength={80}
                    required
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D9D1C2] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="member-profile-phone"
                    className="block text-[11px] font-semibold tracking-[0.12em] uppercase text-[#575049]"
                  >
                    Phone / WhatsApp (Optional)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#8B8174] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="member-profile-phone"
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+256 7XX XXX XXX"
                      maxLength={30}
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm bg-white border border-[#D9D1C2] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                    />
                  </div>
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="p-3 text-xs bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]"
                  >
                    {profileError}
                  </p>
                )}

                {profileNotice && (
                  <p
                    role="status"
                    className="p-3 text-xs bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]"
                  >
                    {profileNotice}
                  </p>
                )}

                {notice && (
                  <p
                    role="status"
                    className="p-3 text-xs bg-[#FFFBEB] border border-[#FCD34D] text-[#78350F]"
                  >
                    {notice}
                  </p>
                )}

                {error && (
                  <p
                    role="alert"
                    className="p-3 text-xs bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={profileSaving}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-2.5 text-xs font-semibold tracking-[0.06em] uppercase bg-[#0B0A08] text-[#FAF5E9] hover:bg-[#23201B] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {profileSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                  )}
                  <span>{profileSaving ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </form>

              {/* Quick Fellowship Links */}
              <div className="pt-5 border-t border-[#E4DDD0] space-y-3">
                <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#7F5E10]">
                  Quick Access
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {isAppLike && (
                    <button
                      type="button"
                      onClick={() => navigateFromAccount('#bible')}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium bg-white border border-[#D9D1C2] hover:border-[#7F5E10] text-[#1C1917] transition-colors cursor-pointer"
                    >
                      <BookMarked className="w-4 h-4 text-[#7F5E10] shrink-0" />
                      <span>Bible Reader &amp; Notes</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateFromAccount('#daily-scripture')}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium bg-white border border-[#D9D1C2] hover:border-[#7F5E10] text-[#1C1917] transition-colors cursor-pointer"
                  >
                    <Sun className="w-4 h-4 text-[#7F5E10] shrink-0" />
                    <span>Daily Scripture</span>
                  </button>
                  {isAppLike && (
                    <button
                      type="button"
                      onClick={() => navigateFromAccount('#prayer-request')}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium bg-white border border-[#D9D1C2] hover:border-[#7F5E10] text-[#1C1917] transition-colors cursor-pointer"
                    >
                      <HeartHandshake className="w-4 h-4 text-[#7F5E10] shrink-0" />
                      <span>Prayer Requests</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigateFromAccount('#share-testimony')}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-medium bg-white border border-[#D9D1C2] hover:border-[#7F5E10] text-[#1C1917] transition-colors cursor-pointer"
                  >
                    <PenLine className="w-4 h-4 text-[#7F5E10] shrink-0" />
                    <span>Share Testimony</span>
                  </button>
                </div>
              </div>

              {/* Mobile Sign-Out */}
              <div className="sm:hidden pt-4 border-t border-[#E4DDD0]">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={authActionLoading}
                  className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-medium border border-[#D9D1C2] bg-white text-[#7C2D12] hover:bg-[#FEF2F2] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}