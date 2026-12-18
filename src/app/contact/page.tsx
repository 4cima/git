'use client';

import { useState } from 'react';

export default function ContactPage() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: fd.get('subject'),
          message: fd.get('message')
        })
      });
      if (res.ok) setSent(true);
      else setError('تعذّر إرسال الرسالة، حاول مرة أخرى.');
    } catch {
      setError('تعذّر الوصول للخادم، تأكد من الاتصال وحاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-24 text-right sm:px-6" dir="rtl">
      <h1 className="text-3xl font-extrabold text-paper md:text-4xl">الاقتراحات والشكاوى</h1>
      <p className="mb-8 mt-2 text-muted">اكتب لنا أي اقتراح أو مشكلة، ونقرأ كل رسالة.</p>
      {sent ? (
        <div role="status" className="rounded-2xl border border-ok/40 bg-ok/10 p-8 text-center font-bold text-paper">
          تم الاستلام بنجاح، شكراً لك!
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-center text-sm font-bold text-paper">
              {error}
            </div>
          )}
          <input
            name="subject"
            aria-label="عنوان الموضوع"
            placeholder="عنوان الموضوع"
            className="w-full rounded-xl border border-line bg-surface p-4 text-paper placeholder-subtle outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
            required
          />
          <textarea
            name="message"
            aria-label="نص الرسالة"
            placeholder="اكتب اقتراحك أو شكواك بالتفصيل هنا..."
            rows={6}
            className="w-full rounded-xl border border-line bg-surface p-4 text-paper placeholder-subtle outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
            required
          />
          <button
            disabled={loading}
            className="btn-primary h-14 w-full text-base disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'جاري الإرسال...' : 'إرسال الرسالة'}
          </button>
        </form>
      )}
    </div>
  );
}
