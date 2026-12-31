'use client';

/**
 * Export and import every content section as one bundle (f-content-seeds
 * t-197), on the Content landing page.
 *
 * Two dialogs. **Export** ticks the sections to include (all, by default) and
 * whether to add their version history, then downloads one file. **Import**
 * reads a bundle, offers only the sections it holds, previews them together
 * (nothing is written) and applies them together or not at all. Changing any
 * choice drops the preview, so the plan on screen is always the one apply runs:
 * the choices are held while a request runs, and a preview overtaken by a change
 * or a close is never shown (t-203). The dialog stays open during an apply, so
 * its outcome is always seen.
 *
 * @see lib/app/content/bundle/service.ts
 */

import { useState } from 'react';
import { Download, Upload } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldHelp } from '@/components/ui/field-help';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { downloadExport, send } from '@/components/app/admin/content/client';
import {
  NoticeLine,
  PlanView,
  useSupersede,
  type ImportRequest,
  type Notice,
} from '@/components/app/admin/content/parts';
import {
  CONTENT_BUNDLE_IMPORT_ENDPOINT,
  CONTENT_BUNDLE_IMPORT_PREVIEW_ENDPOINT,
  contentBundleExportEndpoint,
} from '@/lib/app/content/admin/endpoint';
import {
  CONTENT_BUNDLE_SECTIONS,
  CONTENT_BUNDLE_SECTION_COPY,
  contentBundleSchema,
  type ParsedContentBundle,
  type ContentBundlePlan,
  type ContentBundleSection,
} from '@/lib/app/content/bundle/format';

export function ContentBundlePanel() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ExportBundleDialog />
      <ImportBundleDialog />
      <FieldHelp title="Moving content between environments">
        Export the content edited here, in Voice, Safety and Data slots as one file, then import it
        into another environment&apos;s admin. Each section in the file is exactly what that
        section&apos;s own export writes. Importing previews every section together first, and
        applies them together or not at all.
      </FieldHelp>
    </div>
  );
}

/** One section's box, with its ⓘ. */
function SectionBox({
  section,
  checked,
  onChange,
  idPrefix,
  disabled,
}: {
  section: ContentBundleSection;
  checked: boolean;
  onChange: (checked: boolean) => void;
  idPrefix: string;
  disabled?: boolean;
}) {
  const copy = CONTENT_BUNDLE_SECTION_COPY[section];
  const id = `${idPrefix}-${section}`;
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <label htmlFor={id} className="text-sm">
        {copy.label}
      </label>
      <FieldHelp title={copy.label}>{copy.help}</FieldHelp>
    </div>
  );
}

function toggle(
  list: readonly ContentBundleSection[],
  section: ContentBundleSection,
  on: boolean
): ContentBundleSection[] {
  return CONTENT_BUNDLE_SECTIONS.filter((each) => (each === section ? on : list.includes(each)));
}

// ─── Export ─────────────────────────────────────────────────────────────────

function ExportBundleDialog() {
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState<ContentBundleSection[]>([...CONTENT_BUNDLE_SECTIONS]);
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function download() {
    setBusy(true);
    setNotice(null);
    const result = await downloadExport(
      contentBundleExportEndpoint(sections, history),
      'lelanea-content.json'
    );
    setBusy(false);
    setNotice(
      result.ok
        ? { tone: 'ok', text: 'Downloaded. Import it from this page in the other environment.' }
        : { tone: 'error', text: result.message }
    );
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Download className="mr-1 h-4 w-4" aria-hidden />
        Export content
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setNotice(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Export content</DialogTitle>
            <DialogDescription>
              Choose what goes in the file. A section with nothing stored yet is left out and named
              in the file.
            </DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">Sections</legend>
            {CONTENT_BUNDLE_SECTIONS.map((section) => (
              <SectionBox
                key={section}
                section={section}
                idPrefix="bundle-export"
                checked={sections.includes(section)}
                onChange={(on) => setSections((list) => toggle(list, section, on))}
              />
            ))}
          </fieldset>
          <div className="flex items-center gap-2 border-t pt-3">
            <Checkbox id="bundle-export-history" checked={history} onCheckedChange={setHistory} />
            <label htmlFor="bundle-export-history" className="text-sm">
              Include version history
            </label>
            <FieldHelp title="Include version history">
              Adds every earlier revision of each item, with when it changed and which fields, as a
              record. It never says who made a change. Importing the file applies what is current
              and does not copy this history into the other environment, which keeps its own.
            </FieldHelp>
          </div>
          <NoticeLine notice={notice} />
          <DialogFooter>
            <Button
              type="button"
              disabled={busy || sections.length === 0}
              onClick={() => void download()}
            >
              <Download className="mr-1 h-4 w-4" aria-hidden />
              Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Import ─────────────────────────────────────────────────────────────────

function ImportBundleDialog() {
  const [open, setOpen] = useState(false);
  const [bundle, setBundle] = useState<ParsedContentBundle | null>(null);
  const [sections, setSections] = useState<ContentBundleSection[]>([]);
  const [removeAbsent, setRemoveAbsent] = useState(false);
  const [plan, setPlan] = useState<ContentBundlePlan | null>(null);
  const [running, setRunning] = useState<ImportRequest>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const supersede = useSupersede();
  const busy = running !== null;

  const held = bundle ? CONTENT_BUNDLE_SECTIONS.filter((section) => bundle.sections[section]) : [];

  /** A choice changed: the plan on screen, or on its way, was made with the old one. */
  function dropPreview() {
    setRunning(null);
    setPlan(null);
    return supersede();
  }

  function reset() {
    setBundle(null);
    setSections([]);
    setRemoveAbsent(false);
    setNotice(null);
    return dropPreview();
  }

  async function chooseFile(file: File | undefined) {
    const isCurrent = reset();
    if (!file) return;
    let raw: unknown;
    try {
      const text = await file.text();
      if (!isCurrent()) return;
      raw = JSON.parse(text);
    } catch {
      if (!isCurrent()) return;
      setNotice({ tone: 'error', text: 'That is not valid JSON. Choose the whole file again.' });
      return;
    }
    const parsed = contentBundleSchema.safeParse(raw);
    if (!parsed.success) {
      setNotice({
        tone: 'error',
        text: 'That is not a content bundle. Export one with "Export content" on this page; a single section’s file is imported on that section’s own page.',
      });
      return;
    }
    setBundle(parsed.data);
    setSections(CONTENT_BUNDLE_SECTIONS.filter((section) => parsed.data.sections[section]));
  }

  function body() {
    return { bundle, sections, removeAbsent };
  }

  async function preview() {
    const isCurrent = supersede();
    setRunning('preview');
    const result = await send<{ plan: ContentBundlePlan }>(
      'POST',
      CONTENT_BUNDLE_IMPORT_PREVIEW_ENDPOINT,
      body()
    );
    if (!isCurrent()) return;
    setRunning(null);
    if (result.ok) {
      setPlan(result.data.plan);
      setNotice(null);
    } else {
      setPlan(null);
      setNotice({ tone: 'error', text: result.message });
    }
  }

  async function apply() {
    setRunning('apply');
    const result = await send<{ plan: ContentBundlePlan }>(
      'POST',
      CONTENT_BUNDLE_IMPORT_ENDPOINT,
      body()
    );
    setRunning(null);
    if (!result.ok) {
      setNotice({ tone: 'error', text: result.message });
      return;
    }
    const applied = result.data.plan;
    setPlan(null);
    const failures = applied.afterFailures ?? [];
    setNotice(
      failures.length > 0
        ? { tone: 'warn', text: failures.join(' ') }
        : {
            tone: 'ok',
            text: applied.writesNothing
              ? 'The file matched what is stored. Nothing was written.'
              : 'Imported. Every change is in each item’s history, as your edit.',
          }
    );
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <Upload className="mr-1 h-4 w-4" aria-hidden />
        Import content
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          // Closing would hide whether the import went in.
          if (running === 'apply') return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import content</DialogTitle>
            <DialogDescription>
              Choose a file exported with &quot;Export content&quot;. Preview writes nothing; apply
              writes every chosen section, or none of them if any cannot be applied.
            </DialogDescription>
          </DialogHeader>

          <label className="text-sm">
            <span className="sr-only">Choose a content bundle to import</span>
            <input
              type="file"
              accept="application/json,.json"
              disabled={busy}
              onChange={(event) => {
                // A file window opened before Apply was pressed can still answer during it.
                if (running === 'apply') event.target.value = '';
                else void chooseFile(event.target.files?.[0]);
              }}
              className="text-sm"
            />
          </label>

          {bundle && (
            <>
              <p className="text-muted-foreground text-xs">
                Exported {new Date(bundle.exportedAt).toLocaleString()} from app version{' '}
                {bundle.versions.app}
                {bundle.includesHistory ? ', with version history (kept as a record only)' : ''}.
                {bundle.skipped.length > 0 &&
                  ` Left out because nothing was stored: ${bundle.skipped
                    .map((entry) => CONTENT_BUNDLE_SECTION_COPY[entry.section].label)
                    .join(', ')}.`}
              </p>
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Sections to import</legend>
                {held.map((section) => (
                  <SectionBox
                    key={section}
                    section={section}
                    idPrefix="bundle-import"
                    checked={sections.includes(section)}
                    disabled={busy}
                    onChange={(on) => {
                      setSections((list) => toggle(list, section, on));
                      dropPreview();
                    }}
                  />
                ))}
              </fieldset>
              <div className="flex items-center gap-2 border-t pt-3">
                <Checkbox
                  id="bundle-import-remove"
                  checked={removeAbsent}
                  disabled={busy}
                  onCheckedChange={(on) => {
                    setRemoveAbsent(on);
                    dropPreview();
                  }}
                />
                <label htmlFor="bundle-import-remove" className="text-sm">
                  Also remove what the file leaves out
                </label>
                <FieldHelp title="Also remove what the file leaves out">
                  Off, anything stored here that a section&apos;s file leaves out is kept. On, it is
                  removed: documents, questions and words are deleted, resources and data slots
                  retire. Anything still in use is never removed, and the preview names it. The
                  journey keeps every tier and module either way.
                </FieldHelp>
              </div>
            </>
          )}

          <NoticeLine notice={notice} />
          {running === 'apply' && (
            <p role="status" className="text-muted-foreground text-sm">
              Importing. This window stays open until it finishes.
            </p>
          )}

          {plan && <BundlePlanView plan={plan} />}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !bundle || sections.length === 0}
              onClick={() => void preview()}
            >
              Preview import
            </Button>
            <Button
              type="button"
              disabled={busy || plan === null || plan.refusals.length > 0 || plan.writesNothing}
              onClick={() => void apply()}
            >
              Apply import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function BundlePlanView({ plan }: { plan: ContentBundlePlan }) {
  return (
    <div className="space-y-4 text-sm">
      {plan.refusals.length > 0 && (
        <p role="alert" className="text-destructive font-medium">
          This file cannot be applied until every section below can be. Nothing will be written.
        </p>
      )}
      {plan.notices.length > 0 && (
        <div className="rounded-md border border-amber-500/50 p-3 text-amber-800 dark:text-amber-300">
          <p className="font-medium">Before you apply:</p>
          <ul className="mt-1 list-disc pl-5">
            {plan.notices.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {plan.writesNothing && plan.refusals.length === 0 && (
        <p className="text-muted-foreground">
          Every chosen section matches what is stored. Applying would change nothing.
        </p>
      )}
      {plan.sections.map(({ section, label, plan: sectionPlan }) => (
        <section key={section} className="space-y-1 rounded-md border p-3">
          <h4 className="font-medium">{label}</h4>
          <PlanView plan={sectionPlan} />
        </section>
      ))}
    </div>
  );
}
