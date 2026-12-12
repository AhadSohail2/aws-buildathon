"use client";

import { FaInstagram, FaLinkedin } from "react-icons/fa";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  ChevronsUpDown,
  CircleUser,
  Clock,
  FileText,
  Loader2,
  Lock,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  changeEmail,
  changePassword,
} from "@/lib/auth-client";
import { logoutAction } from "@/app/actions";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "profile", label: "Profile", icon: CircleUser },
  { id: "accounts", label: "Connected accounts", icon: FaInstagram },
  { id: "approval", label: "Approval", icon: Check },
  { id: "schedule", label: "Schedule", icon: Clock },
  { id: "security", label: "Security", icon: Lock },
] as const;

type TabId = (typeof TABS)[number]["id"];

type NotificationPrefs = {
  approvalRequests: boolean;
  uploadSuccesses: boolean;
  uploadFailures: boolean;
  accountIssues: boolean;
};

type Profile = {
  name: string | null;
  email: string | null;
  emailVerified: boolean;
};

type ConnectedAccount = {
  id: string;
  platform: string;
  username: string | null;
  displayName: string | null;
  profileImage: string | null;
  isConnected: boolean;
  accountState: string;
  schedules: {
    dayOfWeek: number;
    scheduledTime: string;
    timezone: string | null;
    isActive: boolean;
  }[];
  settings: {
    approvalMode: string;
    waitDurationMinutes: number | null;
    notificationEmail: string | null;
  } | null;
};

type SettingsData = {
  profile: Profile;
  notifications: NotificationPrefs;
  accounts: ConnectedAccount[];
};

const DAYS: { label: string; value: number }[] = [
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
  { label: "Sun", value: 0 },
];

const APPROVAL_MODES = [
  {
    id: "AUTO_UPLOAD",
    icon: Zap,
    label: "Auto-upload",
    desc: "Publish straight away. Notify after.",
  },
  {
    id: "NOTIFY_AND_WAIT",
    icon: Bell,
    label: "Notify & wait",
    desc: "Ask before publishing. Recommended.",
    recommended: true,
  },
  {
    id: "DRAFT_ONLY",
    icon: FileText,
    label: "Draft only",
    desc: "Save as draft. Never publish without me.",
  },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FALLBACK_TIMEZONES = [
  "UTC",
  "Asia/Karachi",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
];

function getTimezones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] })
      .supportedValuesOf;
    if (typeof fn === "function") {
      const list = fn("timeZone");
      if (Array.isArray(list) && list.length > 0) return list;
    }
  } catch {
    /* fall through */
  }
  return FALLBACK_TIMEZONES;
}

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function buildApprovalState(
  accounts: ConnectedAccount[],
  userEmail: string | null
): Record<string, ApprovalState> {
  const init: Record<string, ApprovalState> = {};
  for (const a of accounts) {
    const set = a.settings;
    init[a.id] = {
      mode: set?.approvalMode || "NOTIFY_AND_WAIT",
      email: set?.notificationEmail || userEmail || "",
      waitHours: set?.waitDurationMinutes
        ? Math.round(set.waitDurationMinutes / 60)
        : 2,
    };
  }
  return init;
}

function buildScheduleState(
  accounts: ConnectedAccount[]
): Record<string, ScheduleState> {
  const tz = browserTimezone();
  const init: Record<string, ScheduleState> = {};
  for (const a of accounts) {
    const days = Array.from(new Set(a.schedules.map((s) => s.dayOfWeek)));
    const firstTime = a.schedules[0]?.scheduledTime;
    const time = firstTime && firstTime !== "23:59" ? firstTime : "";
    init[a.id] = {
      days,
      time,
      timezone: a.schedules[0]?.timezone || tz,
    };
  }
  return init;
}

export default function Settings() {
  const [tab, setTab] = useState<TabId>("profile");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<SettingsData | null>(null);

  const refresh = async () => {
    const res = await fetch("/api/settings");
    if (!res.ok) throw new Error("Failed to load settings");
    const json = (await res.json()) as SettingsData;
    setData(json);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch("/api/settings");
        if (!res.ok) throw new Error("Failed to load settings");
        const json = (await res.json()) as SettingsData;
        if (active) setData(json);
      } catch {
        if (active) toast.error("Failed to load settings");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-sage-deep" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center text-ink/60 py-20">
        Could not load settings. Please refresh the page.
      </div>
    );
  }

  const connectedAccounts = data.accounts.filter((a) => a.isConnected);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-sage text-xs uppercase tracking-[0.25em]">
          Settings
        </div>
        <h1 className="mt-1 font-display text-5xl">Make it yours.</h1>
      </div>
      <div className="grid lg:grid-cols-[220px_1fr] gap-6">
        <nav className="space-y-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 h-10 rounded-xl text-sm transition",
                  tab === t.id
                    ? "bg-sage-deep text-cream"
                    : "text-ink/70 hover:bg-cream-soft"
                )}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </nav>
        <div className="space-y-5">
          {tab === "profile" && (
            <ProfileTab
              profile={data.profile}
              notifications={data.notifications}
              onProfileSaved={(profile) =>
                setData((d) => (d ? { ...d, profile } : d))
              }
              onNotificationsSaved={(notifications) =>
                setData((d) => (d ? { ...d, notifications } : d))
              }
            />
          )}
          {tab === "accounts" && (
            <AccountsTab
              accounts={data.accounts}
              onRefresh={async () => {
                try {
                  await refresh();
                } catch {
                  toast.error("Failed to refresh accounts");
                }
              }}
            />
          )}
          {tab === "approval" && (
            <ApprovalTab
              key={connectedAccounts.map((a) => a.id).join("-")}
              accounts={connectedAccounts}
              userEmail={data.profile.email}
            />
          )}
          {tab === "schedule" && (
            <ScheduleTab
              key={connectedAccounts.map((a) => a.id).join("-")}
              accounts={connectedAccounts}
            />
          )}
          {tab === "security" && <SecurityTab email={data.profile.email} />}
        </div>
      </div>
    </div>
  );
}

function Card({
  title,
  sub,
  children,
  action,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass rounded-3xl p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="font-display text-2xl">{title}</div>
          {sub && <div className="text-sm text-ink/60 mt-0.5">{sub}</div>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function ProfileTab({
  profile,
  notifications,
  onProfileSaved,
  onNotificationsSaved,
}: {
  profile: Profile;
  notifications: NotificationPrefs;
  onProfileSaved: (profile: Profile) => void;
  onNotificationsSaved: (notifications: NotificationPrefs) => void;
}) {
  const [name, setName] = useState(profile.name ?? "");
  const [prefs, setPrefs] = useState(notifications);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingNotifs, setSavingNotifs] = useState(false);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to save profile");
      }
      const json = await res.json();
      onProfileSaved(json.profile);
      toast.success("Profile saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const saveNotifications = async () => {
    setSavingNotifs(true);
    try {
      const res = await fetch("/api/user/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to save notifications");
      }
      const json = await res.json();
      onNotificationsSaved(json.notifications);
      toast.success("Notification preferences saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingNotifs(false);
    }
  };

  return (
    <>
      <Card title="Your profile">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={profile.email ?? ""} readOnly className="bg-cream-soft" />
            {profile.emailVerified && (
              <p className="text-xs text-sage-deep">Verified</p>
            )}
          </div>
        </div>
        <Button
          onClick={saveProfile}
          disabled={savingProfile}
          className="mt-5 rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
        >
          {savingProfile ? "Saving…" : "Save"}
        </Button>
      </Card>
      <Card title="Notifications" sub="Control which emails we send you.">
        <div className="space-y-3">
          <Toggle
            label="Approval requests"
            desc="Email me when a post needs my nod"
            on={prefs.approvalRequests}
            onChange={(v) => setPrefs((p) => ({ ...p, approvalRequests: v }))}
          />
          <Toggle
            label="Upload successes"
            desc="When a post goes live"
            on={prefs.uploadSuccesses}
            onChange={(v) => setPrefs((p) => ({ ...p, uploadSuccesses: v }))}
          />
          <Toggle
            label="Upload failures"
            desc="When publishing fails"
            on={prefs.uploadFailures}
            onChange={(v) => setPrefs((p) => ({ ...p, uploadFailures: v }))}
          />
          <Toggle
            label="Account issues"
            desc="Token expired, rate-limited, etc."
            on={prefs.accountIssues}
            onChange={(v) => setPrefs((p) => ({ ...p, accountIssues: v }))}
          />
        </div>
        <Button
          onClick={saveNotifications}
          disabled={savingNotifs}
          className="mt-5 rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
        >
          {savingNotifs ? "Saving…" : "Save preferences"}
        </Button>
      </Card>
    </>
  );
}

function AccountsTab({
  accounts,
  onRefresh,
}: {
  accounts: ConnectedAccount[];
  onRefresh: () => Promise<void>;
}) {
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const instagramAccounts = accounts.filter((a) => a.platform === "INSTAGRAM");

  const disconnect = async (id: string) => {
    setDisconnecting(id);
    try {
      const res = await fetch(`/api/accounts/${id}/disconnect`, {
        method: "POST",
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to disconnect");
      }
      toast.success("Account disconnected");
      await onRefresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDisconnecting(null);
    }
  };

  return (
    <Card title="Connected accounts">
      <div className="space-y-3">
        <Acc
          icon={<FaLinkedin className="h-4 w-4" />}
          color="bg-blue-600"
          name="LinkedIn"
          subtitle="Coming soon"
          action={
            <Button variant="outline" className="rounded-full" disabled>
              Connect
            </Button>
          }
        />
        {instagramAccounts.length === 0 ? (
          <Acc
            icon={<FaInstagram className="h-4 w-4" />}
            color="bg-gradient-to-br from-pink-500 to-orange-500"
            name="Instagram"
            subtitle="Not connected"
            action={
              <Button
                asChild
                variant="outline"
                className="rounded-full"
              >
                <a href="/api/instagram/connect">Connect</a>
              </Button>
            }
          />
        ) : (
          instagramAccounts.map((acc) => (
            <Acc
              key={acc.id}
              icon={<FaInstagram className="h-4 w-4" />}
              color="bg-gradient-to-br from-pink-500 to-orange-500"
              name="Instagram"
              subtitle={
                acc.isConnected
                  ? `Connected as @${acc.username || "your account"}`
                  : "Not connected"
              }
              action={
                acc.isConnected ? (
                  <Button
                    variant="outline"
                    className="rounded-full"
                    disabled={disconnecting === acc.id}
                    onClick={() => disconnect(acc.id)}
                  >
                    {disconnecting === acc.id ? "Disconnecting…" : "Disconnect"}
                  </Button>
                ) : (
                  <Button asChild variant="outline" className="rounded-full">
                    <a href="/api/instagram/connect">Connect</a>
                  </Button>
                )
              }
            />
          ))
        )}
      </div>
    </Card>
  );
}

function Acc({
  icon,
  color,
  name,
  subtitle,
  action,
}: {
  icon: React.ReactNode;
  color: string;
  name: string;
  subtitle: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-cream-soft p-4">
      <div
        className={cn(
          "h-10 w-10 rounded-xl grid place-items-center text-white",
          color
        )}
      >
        {icon}
      </div>
      <div className="flex-1">
        <div className="font-medium">{name}</div>
        <div className="text-xs text-ink/50">{subtitle}</div>
      </div>
      {action}
    </div>
  );
}

type ApprovalState = { mode: string; email: string; waitHours: number };

function ApprovalTab({
  accounts,
  userEmail,
}: {
  accounts: ConnectedAccount[];
  userEmail: string | null;
}) {
  const [stateById, setStateById] = useState(() =>
    buildApprovalState(accounts, userEmail)
  );
  const [saving, setSaving] = useState(false);

  const setMode = (id: string, mode: string) =>
    setStateById((p) => ({ ...p, [id]: { ...p[id], mode } }));
  const setEmail = (id: string, email: string) =>
    setStateById((p) => ({ ...p, [id]: { ...p[id], email } }));
  const setWait = (id: string, waitHours: number) =>
    setStateById((p) => ({ ...p, [id]: { ...p[id], waitHours } }));

  const save = async () => {
    for (const a of accounts) {
      const s = stateById[a.id];
      if (!s) continue;
      if (s.mode !== "DRAFT_ONLY" && !EMAIL_RE.test(s.email)) {
        toast.error("Please enter a valid notification email");
        return;
      }
    }
    setSaving(true);
    try {
      const payload = accounts.map((a) => {
        const s = stateById[a.id];
        return {
          accountId: a.id,
          approvalMode: s.mode,
          waitDurationMinutes:
            s.mode === "NOTIFY_AND_WAIT"
              ? Math.min(720, Math.max(60, s.waitHours * 60))
              : null,
          notificationEmail: s.mode === "DRAFT_ONLY" ? null : s.email,
        };
      });
      const res = await fetch("/api/settings/approval", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accounts: payload }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to save approval settings");
      }
      toast.success("Approval settings saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (accounts.length === 0) {
    return (
      <Card
        title="Approval mode"
        sub="How much should we ask before publishing?"
      >
        <p className="text-sm text-ink/60">
          Connect an Instagram account first to configure approval settings.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {accounts.map((acc) => {
        const s = stateById[acc.id];
        if (!s) return null;
        return (
          <Card
            key={acc.id}
            title="Approval mode"
            sub={`@${acc.username || "your account"} · How much should we ask before publishing?`}
          >
            <div className="space-y-3">
              {APPROVAL_MODES.map((m) => {
                const Icon = m.icon;
                const selected = s.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(acc.id, m.id)}
                    className={cn(
                      "w-full text-left rounded-2xl p-4 flex items-start gap-3 transition",
                      selected ? "bg-sage-deep text-cream" : "bg-cream-soft hover:bg-cream-soft/80"
                    )}
                  >
                    <div
                      className={cn(
                        "h-9 w-9 rounded-xl grid place-items-center flex-shrink-0",
                        selected ? "bg-cream/20" : "bg-sage/10"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{m.label}</span>
                        {"recommended" in m && m.recommended && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-cream/20 uppercase tracking-wide">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p
                        className={cn(
                          "text-sm mt-0.5",
                          selected ? "text-cream/70" : "text-ink/60"
                        )}
                      >
                        {m.desc}
                      </p>
                    </div>
                    {selected && (
                      <div className="h-5 w-5 rounded-full bg-cream/20 grid place-items-center flex-shrink-0">
                        <div className="h-2 w-2 rounded-full bg-cream" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            {s.mode !== "DRAFT_ONLY" && (
              <div className="grid md:grid-cols-2 gap-4 mt-5">
                <div className="space-y-1.5">
                  <Label>Notification email</Label>
                  <Input
                    type="email"
                    value={s.email}
                    onChange={(e) => setEmail(acc.id, e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                {s.mode === "NOTIFY_AND_WAIT" && (
                  <div className="space-y-1.5">
                    <Label>Wait duration (hours)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={s.waitHours}
                      onChange={(e) =>
                        setWait(
                          acc.id,
                          Math.min(12, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                    />
                    <p className="text-[11px] text-ink/50">
                      Auto-post if you don&apos;t respond in time.
                    </p>
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}
      <div className="flex justify-end">
        <Button
          onClick={save}
          disabled={saving}
          className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
        >
          {saving ? "Saving…" : "Save approval settings"}
        </Button>
      </div>
    </div>
  );
}

type ScheduleState = { days: number[]; time: string; timezone: string };

function ScheduleTab({ accounts }: { accounts: ConnectedAccount[] }) {
  const [stateById, setStateById] = useState(() => buildScheduleState(accounts));
  const [saving, setSaving] = useState(false);

  const toggleDay = (id: string, day: number) =>
    setStateById((p) => {
      const cur = p[id];
      const days = cur.days.includes(day)
        ? cur.days.filter((d) => d !== day)
        : [...cur.days, day];
      return { ...p, [id]: { ...cur, days } };
    });

  const saveAccount = async (accountId: string) => {
    const s = stateById[accountId];
    if (!s || s.days.length === 0) {
      toast.error("Please select at least one posting day");
      return false;
    }
    if (!s.timezone) {
      toast.error("Please select a timezone");
      return false;
    }
    const res = await fetch("/api/schedules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId,
        days: s.days,
        time: s.time || null,
        timezone: s.timezone,
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || "Failed to save schedule");
    }
    return true;
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      for (const a of accounts) {
        await saveAccount(a.id);
      }
      toast.success("Schedule saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (accounts.length === 0) {
    return (
      <Card title="Posting schedule">
        <p className="text-sm text-ink/60">
          Connect an Instagram account first to set your posting schedule.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {accounts.map((acc) => {
        const s = stateById[acc.id];
        if (!s) return null;
        return (
          <Card
            key={acc.id}
            title="Posting schedule"
            sub={`@${acc.username || "your account"}`}
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Posting days</Label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => toggleDay(acc.id, d.value)}
                      className={cn(
                        "h-10 w-12 rounded-xl text-xs font-medium border transition",
                        s.days.includes(d.value)
                          ? "bg-sage-deep text-cream border-sage-deep"
                          : "bg-cream-soft border-border hover:border-ink/30 text-ink/70"
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Time</Label>
                  <Input
                    type="time"
                    value={s.time}
                    onChange={(e) =>
                      setStateById((p) => ({
                        ...p,
                        [acc.id]: { ...p[acc.id], time: e.target.value },
                      }))
                    }
                  />
                  <p className="text-[11px] text-ink/50">
                    Leave blank to check at end of day (11:59 PM).
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Timezone</Label>
                  <TimezoneCombobox
                    value={s.timezone}
                    onChange={(tz) =>
                      setStateById((p) => ({
                        ...p,
                        [acc.id]: { ...p[acc.id], timezone: tz },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </Card>
        );
      })}
      <div className="flex justify-end">
        <Button
          onClick={saveAll}
          disabled={saving}
          className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
        >
          {saving ? "Saving…" : "Save schedule"}
        </Button>
      </div>
    </div>
  );
}

function TimezoneCombobox({
  value,
  onChange,
}: {
  value: string;
  onChange: (tz: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [zones] = useState<string[]>(() => getTimezones());

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{value || "Select timezone"}</span>
          <ChevronsUpDown className="h-4 w-4 opacity-50 flex-shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        <Command>
          <CommandInput placeholder="Search timezone..." />
          <CommandList>
            <CommandEmpty>No timezone found.</CommandEmpty>
            <CommandGroup>
              {zones.map((tz) => (
                <CommandItem
                  key={tz}
                  value={tz}
                  onSelect={() => {
                    onChange(tz);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === tz ? "opacity-100" : "opacity-0"
                    )}
                  />
                  {tz}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function SecurityTab({ email }: { email: string | null }) {
  const router = useRouter();
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingEmail, setChangingEmail] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const submitEmailChange = async () => {
    if (!EMAIL_RE.test(newEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }
    setChangingEmail(true);
    try {
      const { error } = await changeEmail({
        newEmail,
        callbackURL: `${window.location.origin}/settings`,
      });
      if (error) throw new Error(error.message);
      toast.success("Check your inbox to confirm the new email");
      setNewEmail("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setChangingEmail(false);
    }
  };

  const submitPasswordChange = async () => {
    if (!currentPassword || !newPassword) {
      toast.error("Please fill in both password fields");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) throw new Error(error.message);
      toast.success("Password updated");
      setCurrentPassword("");
      setNewPassword("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setChangingPassword(false);
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/user/account", { method: "DELETE" });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to delete account");
      }
      toast.success("Social Sync data cleared");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card title="Change email" sub={email ? `Current: ${email}` : undefined}>
        <div className="grid md:grid-cols-2 gap-4 items-end">
          <div className="space-y-1.5">
            <Label>New email</Label>
            <Input
              type="email"
              placeholder="you@example.com"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <Button
            onClick={submitEmailChange}
            disabled={changingEmail}
            className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
          >
            {changingEmail ? "Sending…" : "Send confirmation"}
          </Button>
        </div>
        <p className="text-xs text-ink/50 mt-3">
          We&apos;ll email you a confirmation link before updating your address.
        </p>
      </Card>
      <Card title="Change password">
        <div className="grid md:grid-cols-3 gap-3 items-end">
          <div className="space-y-1.5">
            <Label>Current password</Label>
            <Input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>New password</Label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <Button
            onClick={submitPasswordChange}
            disabled={changingPassword}
            className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
          >
            {changingPassword ? "Updating…" : "Update"}
          </Button>
        </div>
      </Card>
      <Card title="Session" sub="The same sign-in as Karobar, WhatsApp, and Supply Chain.">
        <form action={logoutAction}>
          <Button type="submit" variant="outline" className="rounded-full">
            Log out of Karobar
          </Button>
        </form>
      </Card>
      <Card title="Danger zone" sub="Clears Social Sync data only. Your Karobar store stays.">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              className="rounded-full text-destructive border-destructive/30 hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
              Clear Social Sync data
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear Social Sync data?</AlertDialogTitle>
              <AlertDialogDescription>
                This deletes brand data, connected accounts, posts, and Social
                Sync settings. Your Karobar account and store are not deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={deleteAccount}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? "Clearing…" : "Clear data"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>
    </>
  );
}

function Toggle({
  label,
  desc,
  on,
  onChange,
}: {
  label: string;
  desc: string;
  on: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <div className="font-medium text-sm">{label}</div>
        <div className="text-xs text-ink/50">{desc}</div>
      </div>
      <button
        type="button"
        onClick={() => onChange(!on)}
        className={cn(
          "h-6 w-10 rounded-full transition relative",
          on ? "bg-sage-deep" : "bg-border"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 bg-cream rounded-full transition",
            on ? "left-[1.125rem]" : "left-0.5"
          )}
        />
      </button>
    </div>
  );
}
