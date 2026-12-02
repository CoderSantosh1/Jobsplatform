'use client';

// Shared "SEO" block for the job / result / admit card / answer key / admission forms: optional SEO title and meta
// description with live counters, a Google result preview, and the exam key that links posts about one exam.
import { useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { META_DESCRIPTION_MAX, SEO_TITLE_MAX, detailText, smartTitle } from '@/lib/detail-titles';
import { normaliseExamKey, suggestExamKey } from '@/lib/exam-key';

export type SeoFieldValues = { seoTitle?: string; metaDescription?: string; examKey?: string };

type Props = {
  section: 'jobs' | 'results' | 'admit-cards' | 'answer-keys' | 'admissions';
  /** The whole form, used to build the automatic title/description shown when the overrides are empty. */
  doc: SeoFieldValues & { title?: string };
  onChange: (patch: SeoFieldValues) => void;
  /** True when creating a new post: the exam key is pre-filled from the title until the admin edits it. */
  isNew?: boolean;
};

function Counter({ length, max }: { length: number; max: number }) {
  return (
    <span className={`text-xs tabular-nums ${length > max ? 'font-semibold text-red-600' : 'text-gray-500'}`}>
      {length}/{max}
    </span>
  );
}

export default function SeoFields({ section, doc, onChange, isNew }: Props) {
  const title = String(doc.title ?? '');
  const seoTitle = doc.seoTitle ?? '';
  const metaDescription = doc.metaDescription ?? '';
  const examKey = doc.examKey ?? '';
  const suggestion = suggestExamKey(title);

  // Pre-fill the exam key on new posts while the admin has not typed their own.
  const touched = useRef(!isNew || !!examKey);
  useEffect(() => {
    if (!touched.current && suggestion !== examKey) onChange({ examKey: suggestion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestion]);

  const autoTitle = title ? smartTitle(section, doc) : '';
  const autoDescription = title ? detailText(section, doc).description : '';
  const shownTitle = seoTitle.trim() || autoTitle || 'Post title';
  const shownDescription = (metaDescription.trim() || autoDescription).slice(0, META_DESCRIPTION_MAX);

  return (
    <div className="space-y-3 rounded border border-emerald-200 bg-emerald-50/40 p-3">
      <p className="text-sm font-semibold text-gray-800">Search (SEO) – optional</p>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="seoTitle" className="block text-sm font-medium text-gray-700">
            SEO title (shown in Google; the page H1 keeps the full title)
          </label>
          <Counter length={seoTitle.length} max={SEO_TITLE_MAX} />
        </div>
        <Input
          id="seoTitle"
          name="seoTitle"
          value={seoTitle}
          maxLength={SEO_TITLE_MAX}
          onChange={(e) => onChange({ seoTitle: e.target.value })}
          placeholder={autoTitle || 'e.g. SSC CHSL 2026 – 3131 Posts, Apply by 18 Jul | SRN'}
        />
        <p className="mt-1 text-xs text-gray-500">Leave empty to use the automatic short title shown as the placeholder.</p>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="metaDescription" className="block text-sm font-medium text-gray-700">
            Meta description
          </label>
          <Counter length={metaDescription.length} max={META_DESCRIPTION_MAX} />
        </div>
        <textarea
          id="metaDescription"
          name="metaDescription"
          value={metaDescription}
          maxLength={META_DESCRIPTION_MAX}
          rows={2}
          onChange={(e) => onChange({ metaDescription: e.target.value })}
          placeholder={autoDescription}
          className="mt-1 w-full rounded-md border p-2 text-sm"
        />
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-3" aria-label="Google result preview">
        <p className="text-xs text-gray-500">Google preview</p>
        <p className="truncate text-xs text-gray-600">www.sarkariresultsnow.com › {section}</p>
        <p className="text-lg leading-snug text-[#1a0dab]">{shownTitle}</p>
        <p className="text-sm text-gray-700">{shownDescription}</p>
      </div>

      <div>
        <label htmlFor="examKey" className="block text-sm font-medium text-gray-700">
          Exam key (links this post to the same exam&apos;s other posts and mock test)
        </label>
        <div className="mt-1 flex gap-2">
          <Input
            id="examKey"
            name="examKey"
            value={examKey}
            onChange={(e) => {
              touched.current = true;
              onChange({ examKey: e.target.value.toLowerCase() });
            }}
            onBlur={() => onChange({ examKey: normaliseExamKey(examKey) })}
            placeholder={suggestion || 'e.g. ssc-chsl-2026'}
          />
          {suggestion && suggestion !== examKey && (
            <button
              type="button"
              onClick={() => {
                touched.current = true;
                onChange({ examKey: suggestion });
              }}
              className="shrink-0 rounded-md border border-emerald-300 bg-white px-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
            >
              Use {suggestion}
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-500">Use the same key on the notification, admit card, answer key and result, e.g. ssc-chsl-2026.</p>
      </div>
    </div>
  );
}
