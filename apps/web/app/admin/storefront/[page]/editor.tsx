"use client";

import { Button, ButtonLink, IconButton, IconLink, Logo, Segmented, cx } from "@crackastore/ui";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Monitor,
  Palette,
  Redo2,
  RotateCcw,
  Settings2,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Container, StoreBlocks, type PageData } from "@/components/storefront/sections";
import { WhatsAppButton } from "@/components/storefront/whatsapp-button";
import { discardDraft, publishDraft, saveDraft } from "@/lib/admin/editor-actions";
import type { Product } from "@/lib/data/types";
import type { Locale } from "@/lib/i18n/messages";
import type { Block, BlockType, MenuLink } from "@/lib/storefront/blocks";
import { storeLookAttrs, storeLookStyle, type StoreLook } from "@/lib/storefront/design";
import { ADDABLE_BY_KIND, BLOCK_DEFS, REQUIRED_BY_KIND, createBlock, newBlockId, type PageKind } from "@/lib/storefront/schema";
import { BlockSettings, type FieldContext } from "./block-settings";
import { BLOCK_ICONS, SectionsPanel } from "./sections-panel";
import { ThemePanel } from "./theme-panel";

type Device = "desktop" | "tablet" | "mobile";
const DEVICE_WIDTH: Record<Device, number> = { desktop: 1280, tablet: 768, mobile: 390 };

type Snapshot = { blocks: Block[]; look: StoreLook };
type Panel = "sections" | "theme";
type SaveState = { kind: "saved"; at: string } | { kind: "saving" } | { kind: "error" };

/** Outside the component: only ever called from event handlers. */
const timestamp = () => Date.now();

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

/** Header/announcement stay first, footer last, whatever the merchant drags. */
function pinOrder(blocks: Block[]): Block[] {
  const rank = (b: Block) => (b.type === "announcement" ? 0 : b.type === "header" ? 1 : b.type === "footer" ? 3 : 2);
  return blocks.map((b, i) => ({ b, i })).sort((x, y) => rank(x.b) - rank(y.b) || x.i - y.i).map((x) => x.b);
}

export interface EditorProps {
  page: { slug: string; title: string; blocks: Block[]; savedAt: string };
  /** Home, a content page, or the product/collection template. */
  kind: PageKind;
  /** Every editable page, for the switcher. */
  pages: Array<{ slug: string; title: string; group: string }>;
  /** Home's published header and footer, framing other pages in the preview. */
  chrome: { top: Block[]; footer: Block[] };
  /** Sample product or collection for template previews. */
  pageData: PageData;
  look: StoreLook;
  /** Draft differs from what shoppers see. */
  unpublished: boolean;
  products: Product[];
  collections: string[];
  links: FieldContext["links"];
  menu: { header: MenuLink[]; footer: MenuLink[] };
  tenant: {
    host: string;
    brand: string;
    url: string;
    whatsapp: string | null;
    locale: Locale;
    fontClass: string;
    delivery: { fee: number; freeOver: number };
  };
}

/**
 * Next keeps visited pages alive (hidden) and restores their state. A stale
 * editor could autosave old sections or an old theme over newer ones, so:
 * fresh navigations remount it (key = bfcacheId), and a back/forward restore
 * refetches and adopts the server's copy (see "Server copy" below).
 */
export function StorefrontEditor(props: EditorProps) {
  const { bfcacheId } = useRouter();
  return <Editor key={`${props.page.slug}:${bfcacheId}`} {...props} />;
}

function Editor({ page, kind, pages, chrome, pageData, look: initialLook, unpublished: initiallyUnpublished, products, collections, links, menu, tenant }: EditorProps) {
  const router = useRouter();
  const required = REQUIRED_BY_KIND[kind];
  const addable = ADDABLE_BY_KIND[kind];
  const [blocks, setBlocks] = useState(page.blocks);
  const [look, setLook] = useState(initialLook);
  const [selectedId, setSelectedId] = useState<string | undefined>(
    page.blocks.find((b) => b.type === required)?.id ?? page.blocks.find((b) => b.type === "hero")?.id ?? page.blocks[0]?.id,
  );
  const [device, setDevice] = useState<Device>("desktop");
  const [panel, setPanel] = useState<Panel>("sections");
  /** Below lg the side panels are drawers; this says which one is open. */
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: "saved", at: page.savedAt });
  const [unpublished, setUnpublished] = useState(initiallyUnpublished);
  const [notice, setNotice] = useState<string | null>(null);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Server copy: after a back/forward restore the page is refetched. Adopt the
  // fresh sections and look, unless edits are still waiting to be saved.
  const serverStamp = `${page.savedAt}|${JSON.stringify(initialLook)}`;
  const [seenStamp, setSeenStamp] = useState(serverStamp);
  if (serverStamp !== seenStamp) {
    setSeenStamp(serverStamp);
    if (save.kind !== "saving") {
      setBlocks(page.blocks);
      setLook(initialLook);
      setPast([]);
      setFuture([]);
      setUnpublished(initiallyUnpublished);
      setSave({ kind: "saved", at: page.savedAt });
    }
  }

  const selected = blocks.find((b) => b.id === selectedId);
  const fieldCtx: FieldContext = { theme: look.theme, collections, links };

  // ------------------------------------------------------------ autosave
  // One save in flight at a time; edits made meanwhile are saved right after.
  const latest = useRef<Snapshot>({ blocks, look });
  useEffect(() => {
    latest.current = { blocks, look };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const queued = useRef(false);
  const dirty = useRef(false);
  const flushRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const flush = useCallback((): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (inflight.current) {
      queued.current = true;
      return inflight.current;
    }
    if (!dirty.current) return Promise.resolve();
    dirty.current = false;
    const snap = latest.current;
    setSave({ kind: "saving" });
    const run = saveDraft(page.slug, snap.blocks, snap.look)
      .then(({ savedAt }) => setSave({ kind: "saved", at: savedAt }))
      .catch(() => {
        dirty.current = true;
        setSave({ kind: "error" });
      })
      .finally(() => {
        inflight.current = null;
        if (queued.current) {
          queued.current = false;
          void flushRef.current();
        }
      });
    inflight.current = run;
    return run;
  }, [page.slug]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const schedule = useCallback(() => {
    dirty.current = true;
    setSave({ kind: "saving" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }, [flush]);

  // Hidden by a navigation: save now. Shown again by back/forward: refetch, so
  // the key above remounts the editor with the server's latest copy.
  // Runs only when the editor is shown or hidden (no dependencies): the router
  // object can change identity on every render, which would loop refreshes.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });
  const shownBefore = useRef(false);
  useLayoutEffect(() => {
    if (shownBefore.current) routerRef.current.refresh();
    shownBefore.current = true;
    return () => {
      if (timer.current || dirty.current) void flushRef.current();
    };
  }, []);

  // Warn before leaving with changes that haven't reached the server.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty.current || inflight.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  // ------------------------------------------------------------ history
  const coalesceKey = useRef<{ key: string; at: number } | null>(null);

  const apply = (next: Snapshot, coalesce?: string) => {
    const now = timestamp();
    const merge = coalesce && coalesceKey.current?.key === coalesce && now - coalesceKey.current.at < 1200;
    if (!merge) setPast((p) => [...p.slice(-79), { blocks, look }]);
    coalesceKey.current = coalesce ? { key: coalesce, at: now } : null;
    setFuture([]);
    setBlocks(next.blocks);
    setLook(next.look);
    latest.current = next;
    setUnpublished(true);
    schedule();
  };

  const commitBlocks = (next: Block[], coalesce?: string) => apply({ blocks: next, look }, coalesce);

  const restore = (snap: Snapshot) => {
    setBlocks(snap.blocks);
    setLook(snap.look);
    latest.current = snap;
    coalesceKey.current = null;
    setUnpublished(true);
    if (selectedId && !snap.blocks.some((b) => b.id === selectedId)) setSelectedId(snap.blocks[0]?.id);
    schedule();
  };

  const undo = () => {
    const prev = past.at(-1);
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, { blocks, look }]);
    restore(prev);
  };

  const redo = () => {
    const next = future.at(-1);
    if (!next) return;
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, { blocks, look }]);
    restore(next);
  };

  // Keyboard: Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, Ctrl+Y. Text fields keep their own undo.
  const keys = useRef({ undo, redo });
  useEffect(() => {
    keys.current = { undo, redo };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        keys.current.undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        keys.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ------------------------------------------------------------ section actions
  const say = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 4000);
  };

  const updateBlock = (id: string, patch: Record<string, unknown>, coalesce?: string) =>
    commitBlocks(blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as Block) : b)), coalesce);

  const addBlock = (type: BlockType) => {
    const block = createBlock(type);
    let next: Block[];
    if (BLOCK_DEFS[type].singleton) next = pinOrder([...blocks, block]);
    else {
      const after = selectedId ? blocks.findIndex((b) => b.id === selectedId) : -1;
      const footerAt = blocks.findIndex((b) => b.type === "footer");
      const at = after >= 0 && blocks[after]!.type !== "footer" ? after + 1 : footerAt === -1 ? blocks.length : footerAt;
      next = [...blocks];
      next.splice(at, 0, block);
      next = pinOrder(next);
    }
    commitBlocks(next);
    select(block.id, true);
    say(`${BLOCK_DEFS[type].label} added`);
  };

  const reorder = (from: number, to: number) => {
    const next = [...blocks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    commitBlocks(pinOrder(next));
  };

  const move = (id: string, dir: -1 | 1) => {
    const i = blocks.findIndex((b) => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    reorder(i, j);
  };

  const duplicate = (id: string) => {
    const i = blocks.findIndex((b) => b.id === id);
    const src = blocks[i];
    if (!src || BLOCK_DEFS[src.type].singleton || BLOCK_DEFS[src.type].unique) return;
    const copy = { ...structuredClone(src), id: newBlockId() } as Block;
    const next = [...blocks];
    next.splice(i + 1, 0, copy);
    commitBlocks(next);
    select(copy.id);
    say(`${BLOCK_DEFS[src.type].label} duplicated`);
  };

  const remove = (id: string) => {
    const i = blocks.findIndex((b) => b.id === id);
    const src = blocks[i];
    if (!src || src.type === required) return;
    const next = blocks.filter((b) => b.id !== id);
    commitBlocks(next);
    if (selectedId === id) setSelectedId(next[Math.min(i, next.length - 1)]?.id);
    say(`${BLOCK_DEFS[src.type].label} deleted. Press Undo to bring it back.`);
  };

  const toggle = (id: string) => {
    const b = blocks.find((x) => x.id === id);
    if (b && b.type !== required) updateBlock(id, { visible: !b.visible });
  };

  // ------------------------------------------------------------ selection + preview
  const previewRef = useRef<HTMLDivElement>(null);

  const select = (id: string, scroll = true) => {
    setSelectedId(id);
    setPanel("sections");
    if (scroll) {
      requestAnimationFrame(() =>
        previewRef.current?.querySelector(`[data-block-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
      );
    }
  };

  // Scale the device frame to fit the preview pane.
  const paneRef = useRef<HTMLElement>(null);
  const [paneWidth, setPaneWidth] = useState(0);
  useLayoutEffect(() => {
    const el = paneRef.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry!.contentRect.width;
      setPaneWidth(w);
      // On a phone or tablet (panels are drawers below 1024px), start with the
      // matching preview instead of a tiny desktop.
      if (first && window.innerWidth < 1024) setDevice(window.innerWidth < 640 ? "mobile" : "tablet");
      first = false;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const width = DEVICE_WIDTH[device];
  const scale = paneWidth ? Math.min(1, (paneWidth - 8) / width) : 1;

  // Switching pages: let the autosave land first so nothing is lost.
  const [switching, startSwitch] = useTransition();
  const openPage = (slug: string) =>
    startSwitch(async () => {
      if (timer.current || dirty.current) await flush();
      else if (inflight.current) await inflight.current;
      router.push(`/admin/storefront/${slug}`);
    });

  // ------------------------------------------------------------ publish / discard
  const [publishing, startPublish] = useTransition();
  const publish = () =>
    startPublish(async () => {
      try {
        // Let a pending autosave land first so it can't overwrite the published state.
        if (timer.current || dirty.current) await flush();
        else if (inflight.current) await inflight.current;
        const { publishedAt } = await publishDraft(page.slug, latest.current.blocks, latest.current.look);
        dirty.current = false;
        setSave({ kind: "saved", at: publishedAt });
        setUnpublished(false);
        say("Published. Your store shows these changes now.");
      } catch {
        setSave({ kind: "error" });
        say("Publish failed. Check your connection and try again.");
      }
    });

  const [discarding, startDiscard] = useTransition();
  const discard = () =>
    startDiscard(async () => {
      try {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        dirty.current = false;
        if (inflight.current) await inflight.current;
        const res = await discardDraft(page.slug);
        setPast((p) => [...p, { blocks, look }]);
        setFuture([]);
        setBlocks(res.blocks);
        setLook(res.look);
        latest.current = { blocks: res.blocks, look: res.look };
        setSave({ kind: "saved", at: res.savedAt });
        setUnpublished(false);
        setConfirmDiscard(false);
        if (selectedId && !res.blocks.some((b) => b.id === selectedId)) setSelectedId(res.blocks[0]?.id);
        say("Changes discarded. The editor matches your live store.");
      } catch {
        setConfirmDiscard(false);
        say("Couldn’t discard changes. Try again.");
      }
    });

  const statusText =
    save.kind === "saving" ? "Saving…" : save.kind === "error" ? "Not saved. Check your connection." : `Saved ${clock(save.at)}`;

  const selectedDef = selected ? BLOCK_DEFS[selected.type] : null;
  const SelectedIcon = selected ? BLOCK_ICONS[selected.type] : null;

  return (
    <div className={cx("flex h-dvh flex-col overflow-hidden bg-paper", tenant.fontClass)}>
      {/* Top bar */}
      <header data-surface="dark" className="flex shrink-0 items-center gap-2 bg-ink px-3 py-2 text-paper md:gap-3 md:px-4">
        <IconLink href="/admin/storefront" label="Back to storefront pages" tone="onDark" size="sm" icon={<ChevronLeft aria-hidden />} />
        <span className="hidden sm:block"><Logo /></span>
        <label className="ms-1 flex min-w-0 items-center gap-2 rounded-pill bg-ink-2 py-1 ps-3.5 pe-2 text-sm">
          <span className="sr-only">Page to edit</span>
          <select
            value={page.slug}
            disabled={switching}
            onChange={(e) => openPage(e.target.value)}
            className="max-w-36 min-w-0 cursor-pointer truncate bg-transparent font-medium text-paper outline-none sm:max-w-52 [&>optgroup]:bg-card [&>optgroup]:text-ink"
          >
            {[...new Set(pages.map((p) => p.group))].map((group) => (
              <optgroup key={group} label={group}>
                {pages.filter((p) => p.group === group).map((p) => (
                  <option key={p.slug} value={p.slug} className="bg-card text-ink">{p.title}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="hidden truncate font-mono text-xs text-paper/60 2xl:inline">{tenant.host}</span>
        </label>

        <div className="mx-auto flex items-center gap-1">
          <Segmented<Device>
            aria-label="Preview device"
            variant="onDark"
            size="sm"
            value={device}
            onValueChange={setDevice}
            options={[
              { value: "desktop", label: <span className="sr-only">Desktop</span>, icon: <Monitor aria-hidden /> },
              { value: "tablet", label: <span className="sr-only">Tablet</span>, icon: <Tablet aria-hidden /> },
              { value: "mobile", label: <span className="sr-only">Mobile</span>, icon: <Smartphone aria-hidden /> },
            ]}
          />
          <IconButton label="Undo" tone="onDark" size="sm" icon={<Undo2 aria-hidden />} onClick={undo} disabled={!past.length} />
          <IconButton label="Redo" tone="onDark" size="sm" icon={<Redo2 aria-hidden />} onClick={redo} disabled={!future.length} />
        </div>

        <span className="hidden flex-col items-end leading-tight md:flex">
          <span className={cx("font-mono text-xs", save.kind === "error" ? "text-red-soft" : "text-paper/70")} aria-live="polite">
            {statusText}
          </span>
          <span className="text-2xs text-paper/50">{unpublished ? "Unpublished changes" : "Live"}</span>
        </span>
        {unpublished ? (
          <IconButton label="Discard changes" tone="onDark" size="sm" icon={<RotateCcw aria-hidden />} onClick={() => setConfirmDiscard(true)} disabled={discarding || publishing} />
        ) : null}
        <ButtonLink href={tenant.url} target="_blank" variant="secondary" onDark size="sm" icon={<Eye aria-hidden />} className="max-sm:hidden">
          View store
        </ButtonLink>
        <Button variant="gold" size="sm" onClick={publish} disabled={!unpublished || publishing}>
          {publishing ? "Publishing…" : unpublished ? "Publish" : "Published"}
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Left: sections / theme */}
        <aside
          data-surface="card"
          aria-label="Sections and theme"
          className={cx(
            "flex w-80 shrink-0 flex-col border-e border-line bg-card",
            "max-lg:absolute max-lg:inset-y-0 max-lg:start-0 max-lg:z-40 max-lg:w-[min(22rem,92vw)] max-lg:shadow-pop",
            drawer !== "left" && "max-lg:hidden",
          )}
        >
          <div className="flex items-center gap-2 border-b border-line p-3">
            <Segmented<Panel>
              aria-label="Panel"
              variant="light"
              size="sm"
              fullWidth
              className="flex-1"
              value={panel}
              onValueChange={setPanel}
              options={[
                { value: "sections", label: "Sections", icon: <Layers aria-hidden /> },
                { value: "theme", label: "Theme", icon: <Palette aria-hidden /> },
              ]}
            />
            <IconButton label="Close panel" tone="ghost" size="sm" className="lg:hidden" icon={<X aria-hidden />} onClick={() => setDrawer(null)} />
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto p-3">
            {panel === "sections" ? (
              <SectionsPanel
                title={page.title}
                addable={addable}
                required={required}
                note={kind === "home" ? "Header and footer stay pinned; drag the rest." : "The header and footer come from your Home page. Edit them there."}
                blocks={blocks}
                selectedId={selectedId}
                onSelect={(id) => {
                  select(id);
                  setDrawer((d) => (d ? "right" : d));
                }}
                onReorder={reorder}
                onToggle={toggle}
                onDuplicate={duplicate}
                onDelete={remove}
                onAdd={(type) => {
                  addBlock(type);
                  setDrawer((d) => (d ? "right" : d));
                }}
              />
            ) : (
              <ThemePanel look={look} onChange={(next, coalesce) => apply({ blocks, look: next }, coalesce)} />
            )}
          </div>
        </aside>

        {/* Preview */}
        <main ref={paneRef} aria-label="Live preview" className="relative min-w-0 flex-1 overflow-y-auto bg-sand/50 px-1 py-4 md:p-6">
          <div
            ref={previewRef}
            className="mx-auto overflow-hidden rounded-row bg-card shadow-mockup transition-[width]"
            style={{ width: width * scale }}
          >
            <div className="flex items-center gap-2 bg-sand/70 px-4 py-2">
              <span className="size-2.5 rounded-full bg-red" />
              <span className="size-2.5 rounded-full bg-gold" />
              <span className="size-2.5 rounded-full bg-green" />
              <span className="ms-2 truncate rounded-pill bg-card px-3 py-0.5 font-mono text-xs text-mute">{tenant.host}</span>
              <span className="ms-auto font-mono text-2xs text-mute">{width}px{scale < 1 ? ` · ${Math.round(scale * 100)}%` : ""}</span>
            </div>
            <div
              lang={tenant.locale}
              dir={tenant.locale === "ur" ? "rtl" : "ltr"}
              {...storeLookAttrs(look.design)}
              style={{ ...storeLookStyle(look), width, zoom: scale }}
              className="relative bg-store-bg font-sans text-ink"
            >
              {kind !== "home" ? (
                <div inert className="pointer-events-none">
                  <StoreBlocks blocks={chrome.top} products={[]} look={look} brand={tenant.brand} menu={menu} locale={tenant.locale} />
                </div>
              ) : null}
              {kind === "content" && !["hero", "banner"].includes(blocks.find((b) => b.visible)?.type ?? "") ? (
                <div className="pt-10">
                  <Container className="max-w-3xl">
                    <h1 className="font-display text-heading font-semibold tracking-display-lg">{page.title}</h1>
                  </Container>
                </div>
              ) : null}
              <StoreBlocks
                blocks={blocks}
                products={products}
                page={pageData}
                look={look}
                brand={tenant.brand}
                menu={menu}
                locale={tenant.locale}
                whatsapp={tenant.whatsapp}
                delivery={tenant.delivery}
                selectedId={selectedId}
                onSelect={(id) => {
                  select(id, false);
                  setDrawer((d) => (d === "left" ? null : d));
                }}
                toolbar={(b) => (
                  <BlockToolbar
                    label={BLOCK_DEFS[b.type].label}
                    pinned={Boolean(BLOCK_DEFS[b.type].singleton)}
                    unique={Boolean(BLOCK_DEFS[b.type].unique)}
                    locked={b.type === required}
                    first={blocks[0]?.id === b.id}
                    last={blocks.at(-1)?.id === b.id}
                    visible={b.visible}
                    onUp={() => move(b.id, -1)}
                    onDown={() => move(b.id, 1)}
                    onDuplicate={() => duplicate(b.id)}
                    onToggle={() => toggle(b.id)}
                    onDelete={() => remove(b.id)}
                    onEdit={() => setDrawer("right")}
                    scale={scale}
                  />
                )}
              />
              {blocks.length === 0 ? (
                <p className="px-6 py-20 text-center text-sm text-mute">This page has no sections. Add one from the Sections panel.</p>
              ) : null}
              {kind !== "home" ? (
                <div inert className="pointer-events-none">
                  <StoreBlocks blocks={chrome.footer} products={[]} look={look} brand={tenant.brand} menu={menu} locale={tenant.locale} whatsapp={tenant.whatsapp} />
                </div>
              ) : null}
              <WhatsAppButton
                design={look.design}
                storeWhatsapp={tenant.whatsapp}
                brand={tenant.brand}
                locale={tenant.locale}
                position="absolute"
                editing
              />
            </div>
          </div>
        </main>

        {/* Right: settings for the selected section */}
        <aside
          data-surface="card"
          aria-label="Section settings"
          className={cx(
            "flex w-90 shrink-0 flex-col border-s border-line bg-card",
            "max-lg:absolute max-lg:inset-y-0 max-lg:end-0 max-lg:z-40 max-lg:w-[min(24rem,94vw)] max-lg:shadow-pop",
            drawer !== "right" && "max-lg:hidden",
          )}
        >
          {selected && selectedDef && SelectedIcon ? (
            <>
              <div className="flex items-start gap-3 border-b border-line p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-segment bg-paper">
                  <SelectedIcon aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-title font-semibold tracking-display">{selectedDef.label}</h2>
                  <p className="text-xs text-mute">{selected.visible ? "Visible on your store" : "Hidden from your store"}</p>
                </div>
                <IconButton label="Close settings" tone="ghost" size="sm" className="lg:hidden" icon={<X aria-hidden />} onClick={() => setDrawer(null)} />
              </div>
              <div className="relative min-h-0 flex-1 overflow-y-auto p-4 pb-10">
                <BlockSettings key={selected.id} block={selected} ctx={fieldCtx} onChange={(patch, coalesce) => updateBlock(selected.id, patch, coalesce)} />
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <Settings2 aria-hidden className="size-6 text-mute" />
              <p className="text-sm text-mute">Select a section in the preview or the list to edit it.</p>
            </div>
          )}
        </aside>

        {drawer ? <button type="button" aria-label="Close panel" className="absolute inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setDrawer(null)} /> : null}

        {notice ? (
          <p role="status" className="pointer-events-none absolute bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-pill bg-ink px-4 py-2 text-sm text-paper shadow-pop lg:bottom-6">
            {notice}
          </p>
        ) : null}
      </div>

      {/* Small screens: open the panels from a bottom bar. */}
      <nav aria-label="Editor panels" className="grid shrink-0 grid-cols-3 border-t border-line bg-card lg:hidden">
        <button type="button" onClick={() => { setPanel("sections"); setDrawer("left"); }} className="flex flex-col items-center gap-0.5 py-2 text-xs font-medium">
          <Layers aria-hidden className="size-4" /> Sections
        </button>
        <button type="button" disabled={!selected} onClick={() => setDrawer("right")} className="flex flex-col items-center gap-0.5 py-2 text-xs font-medium disabled:opacity-40">
          <Settings2 aria-hidden className="size-4" /> Edit section
        </button>
        <button type="button" onClick={() => { setPanel("theme"); setDrawer("left"); }} className="flex flex-col items-center gap-0.5 py-2 text-xs font-medium">
          <Palette aria-hidden className="size-4" /> Theme
        </button>
      </nav>

      <ConfirmDialog
        open={confirmDiscard}
        title="Discard unpublished changes?"
        confirmLabel="Discard changes"
        danger
        pending={discarding}
        onConfirm={discard}
        onClose={() => setConfirmDiscard(false)}
      >
        Sections, colours and fonts go back to what your store shows now. You can still undo this while the editor is open.
      </ConfirmDialog>
    </div>
  );
}

function BlockToolbar({
  label,
  pinned,
  first,
  last,
  visible,
  onUp,
  onDown,
  onDuplicate,
  onToggle,
  onDelete,
  onEdit,
  scale,
  unique,
  locked,
}: {
  scale: number;
  unique: boolean;
  locked: boolean;
  label: string;
  pinned: boolean;
  first: boolean;
  last: boolean;
  visible: boolean;
  onUp: () => void;
  onDown: () => void;
  onDuplicate: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const btn = "flex size-8 items-center justify-center rounded-segment hover:bg-ink-2 disabled:opacity-30 [&_svg]:size-4";
  return (
    // Inside the zoomed preview: undo the zoom so the toolbar stays readable.
    <div
      role="toolbar"
      aria-label={`${label} actions`}
      onClick={(e) => e.stopPropagation()}
      className="flex origin-top-right items-center gap-0.5 rounded-input bg-ink p-1 text-paper shadow-pop"
      style={scale !== 1 ? { transform: `scale(${1 / scale})` } : undefined}
    >
      <span className="px-2 text-xs font-semibold whitespace-nowrap">{label}</span>
      <button type="button" className={cx(btn, "lg:hidden")} aria-label={`Edit ${label}`} onClick={onEdit}>
        <Settings2 aria-hidden />
      </button>
      {!pinned ? (
        <>
          <button type="button" className={btn} aria-label={`Move ${label} up`} disabled={first} onClick={onUp}>
            <ArrowUp aria-hidden />
          </button>
          <button type="button" className={btn} aria-label={`Move ${label} down`} disabled={last} onClick={onDown}>
            <ArrowDown aria-hidden />
          </button>
          {!unique ? (
            <button type="button" className={btn} aria-label={`Duplicate ${label}`} onClick={onDuplicate}>
              <Copy aria-hidden />
            </button>
          ) : null}
        </>
      ) : null}
      {!locked ? (
        <>
          <button type="button" className={btn} aria-label={visible ? `Hide ${label}` : `Show ${label}`} onClick={onToggle}>
            {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </button>
          <button type="button" className={btn} aria-label={`Delete ${label}`} onClick={onDelete}>
            <Trash2 aria-hidden />
          </button>
        </>
      ) : null}
    </div>
  );
}
