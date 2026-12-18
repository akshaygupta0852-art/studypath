import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowRight, Check, FileUp, Loader2, Trash2 } from 'lucide-react';
import type { Syllabus } from '../../shared/types';
import { api } from '../lib/api';

export function SyllabusManagerView({
  syllabi,
  enrolledIds,
  onChanged,
  onOpenRoadmap,
}: {
  syllabi: Syllabus[];
  enrolledIds: string[];
  onChanged: () => Promise<void>;
  onOpenRoadmap: (syllabusId: string) => void;
}) {
  const [courseCode, setCourseCode] = useState('');
  const [title, setTitle] = useState('');
  const [university, setUniversity] = useState('RGPV Bhopal');
  const [branch, setBranch] = useState('Computer Science & Engineering');
  const [semester, setSemester] = useState(5);
  const [rawText, setRawText] = useState('');
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp' | 'text/plain';
    base64: string;
  } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Please upload a file smaller than 4 MB.');
      return;
    }
    const allowed: Record<
      string,
      'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp' | 'text/plain'
    > = {
      'application/pdf': 'application/pdf',
      'image/png': 'image/png',
      'image/jpeg': 'image/jpeg',
      'image/webp': 'image/webp',
      'text/plain': 'text/plain',
    };
    const mime = allowed[file.type] || (file.name.endsWith('.txt') ? 'text/plain' : undefined);
    if (!mime) {
      setError('Supported formats: PDF, PNG, JPG, WebP, or TXT.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setFileInfo({ name: file.name, mimeType: mime, base64 });
    };
    reader.readAsDataURL(file);
  }

  async function handleUploadSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    if (!rawText.trim() && !fileInfo) {
      setError('Paste syllabus unit lines or attach a syllabus PDF/image.');
      return;
    }
    setParsing(true);
    try {
      const res = await api.parseAndUploadSyllabus({
        courseCode: courseCode.trim(),
        title: title.trim(),
        university: university.trim() || 'RGPV Bhopal',
        branch: branch.trim() || 'Computer Science & Engineering',
        semester,
        rawText: rawText.trim() || undefined,
        fileMimeType: fileInfo?.mimeType,
        fileBase64: fileInfo?.base64,
      });
      await onChanged();
      setCourseCode('');
      setTitle('');
      setRawText('');
      setFileInfo(null);
      if (fileRef.current) fileRef.current.value = '';
      setSuccessMessage(
        `Created ${res.syllabus.code} with ${res.syllabus.topics.length} structured topics.`,
      );
      onOpenRoadmap(res.syllabus.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse syllabus.');
    } finally {
      setParsing(false);
    }
  }

  async function handleEnroll(id: string) {
    setEnrollingId(id);
    try {
      await api.enrollSyllabus(id);
      await onChanged();
      onOpenRoadmap(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enroll in syllabus.');
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteSyllabus(id);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete syllabus.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-line">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
          Syllabus Library &amp; Upload
        </h1>
        <p className="text-sm text-ink-secondary mt-1.5 max-w-2xl">
          Enroll in curated RGPV semester courses or paste/upload your own syllabus PDF to generate a
          structured, prerequisite-linked knowledge roadmap.
        </p>
      </div>

      {/* Upload / Parse Form */}
      <section className="bg-surface border border-line rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-ink">
          Upload or paste a custom syllabus
        </h2>
        <p className="text-xs text-ink-secondary mt-1">
          Attach your university PDF/screenshot or paste unit outlines directly. We will extract
          ordered topics, exam weightage, and DSA relevance automatically.
        </p>

        <form onSubmit={handleUploadSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="syl-code" className="block text-xs font-medium text-ink-secondary mb-1">
                Course code
              </label>
              <input
                id="syl-code"
                type="text"
                required
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value.toUpperCase())}
                placeholder="CS-602"
                className="w-full px-3 py-2 text-sm font-mono bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
              />
            </div>
            <div className="sm:col-span-6">
              <label htmlFor="syl-title" className="block text-xs font-medium text-ink-secondary mb-1">
                Course title
              </label>
              <input
                id="syl-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Computer Networks"
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="syl-sem" className="block text-xs font-medium text-ink-secondary mb-1">
                Semester
              </label>
              <select
                id="syl-sem"
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none tabular-nums"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="syl-uni" className="block text-xs font-medium text-ink-secondary mb-1">
                University
              </label>
              <input
                id="syl-uni"
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="syl-branch" className="block text-xs font-medium text-ink-secondary mb-1">
                Branch
              </label>
              <input
                id="syl-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="syl-text" className="block text-xs font-medium text-ink-secondary mb-1">
              Syllabus units &amp; topics (paste text)
            </label>
            <textarea
              id="syl-text"
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Unit 1: OSI & TCP/IP Reference Models, Transmission Media, Switching\nUnit 2: Framing, Error Detection (CRC), Sliding Window Protocols\nUnit 3: IPv4 Addressing, Subnetting, Routing Algorithms (Dijkstra, Distance Vector)...`}
              className="w-full px-3 py-2.5 text-sm bg-surface border border-line rounded-lg focus:border-cobalt focus:outline-none resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                onChange={handleFileChange}
                className="hidden"
                id="syllabus-file-upload"
              />
              <label
                htmlFor="syllabus-file-upload"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-ink bg-surface border border-line hover:border-line-strong rounded-lg cursor-pointer transition-colors whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5 text-cobalt" />
                <span>{fileInfo ? fileInfo.name : 'Attach PDF / Image / TXT'}</span>
              </label>
              {fileInfo && (
                <button
                  type="button"
                  onClick={() => {
                    setFileInfo(null);
                    if (fileRef.current) fileRef.current.value = '';
                  }}
                  className="text-xs text-ink-muted hover:text-ink"
                >
                  Remove
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={parsing}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-cobalt hover:bg-cobalt-hover disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {parsing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Building Roadmap...</span>
                </>
              ) : (
                <>
                  <span>Generate Syllabus Roadmap</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {error && (
            <p className="text-xs text-gap bg-gap-wash border border-red-200 rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}
          {successMessage && (
            <p className="text-xs text-mastered bg-mastered-wash border border-emerald-200 rounded-lg px-3 py-2">
              {successMessage}
            </p>
          )}
        </form>
      </section>

      {/* Catalog & Custom Grid */}
      <section>
        <h2 className="font-display text-lg font-semibold text-ink mb-4">Available syllabi</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {syllabi.map((syl) => {
            const isEnrolled = enrolledIds.includes(syl.id);
            return (
              <div
                key={syl.id}
                className="bg-surface border border-line rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span className="font-mono font-medium text-ink-secondary">
                      {syl.code} · Sem {syl.semester} ·{' '}
                      {syl.source === 'custom' ? 'Uploaded' : 'RGPV Template'}
                    </span>
                    <span className="tabular-nums">{syl.topics.length} topics</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-ink mt-2">
                    {syl.title}
                  </h3>
                  <p className="text-xs text-ink-secondary mt-1.5 leading-relaxed">
                    {syl.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-line">
                  <div className="flex items-center gap-2">
                    {isEnrolled ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-mastered">
                        <Check className="w-3.5 h-3.5" /> Enrolled
                      </span>
                    ) : (
                      <span className="text-xs text-ink-muted">{syl.university}</span>
                    )}
                    {syl.source === 'custom' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(syl.id)}
                        aria-label={`Delete ${syl.code}`}
                        className="p-1.5 text-ink-muted hover:text-gap transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={enrollingId === syl.id}
                    onClick={() => (isEnrolled ? onOpenRoadmap(syl.id) : handleEnroll(syl.id))}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isEnrolled
                        ? 'text-cobalt bg-cobalt-wash hover:bg-blue-100'
                        : 'text-white bg-ink hover:bg-slate-800'
                    }`}
                  >
                    {enrollingId === syl.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <span>{isEnrolled ? 'Open Roadmap' : 'Enroll & Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
