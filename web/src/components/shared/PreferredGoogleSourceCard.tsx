import colors from "@/constants/colors";

const GOOGLE_FOLLOW_URL = "https://www.google.com/preferences/source?q=Ecommercemobilenp.com";

const PreferredGoogleSourceCard = () => {
  return (
    <section className="py-6 md:py-8" aria-label="Preferred source on Google">
      <a
        href={GOOGLE_FOLLOW_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-2xl p-3 md:p-4 transition-shadow hover:shadow-premium-lg"
        style={{ backgroundColor: colors.white, border: `1px solid ${colors.border}` }}
      >
        <div
          className="w-full rounded-xl px-3 py-3 md:px-4 md:py-3 flex items-center justify-between gap-3"
          style={{ border: `1px solid ${colors.border}` }}
        >
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 flex items-center justify-center" aria-hidden>
              <svg viewBox="0 0 24 24" className="w-6 h-6" role="img" aria-label="Google">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.8 3.2 14.6 2.3 12 2.3 6.7 2.3 2.3 6.7 2.3 12S6.7 21.7 12 21.7c6.9 0 9.1-4.8 9.1-7.3 0-.5 0-.9-.1-1.3H12z"
                />
                <path fill="#34A853" d="M2.3 12c0 1.7.4 3.2 1.2 4.6l3.8-2.9c-.2-.5-.3-1.1-.3-1.7s.1-1.2.3-1.7L3.5 7.4A9.6 9.6 0 0 0 2.3 12z" />
                <path fill="#FBBC05" d="M12 21.7c2.6 0 4.8-.9 6.4-2.5l-3.1-2.4c-.8.6-1.9 1.1-3.3 1.1-2.5 0-4.7-1.7-5.5-4L2.8 16A9.7 9.7 0 0 0 12 21.7z" />
                <path fill="#4285F4" d="M21.1 13.1c.1-.4.1-.8.1-1.1s0-.8-.1-1.1H12v2.2h5.2c-.2 1.1-.8 2.1-1.8 2.8l3.1 2.4c1.8-1.7 2.6-4.1 2.6-7.2z" />
              </svg>
            </span>
            <p className="text-sm md:text-base font-semibold" style={{ color: colors.textPrimary }}>
              Add us as a preferred source on Google
            </p>
          </div>
          <span className="text-xl leading-none" style={{ color: colors.textMuted }} aria-hidden>
            »
          </span>
        </div>
      </a>
    </section>
  );
};

export default PreferredGoogleSourceCard;
