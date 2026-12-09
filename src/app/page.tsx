const academyWebsite = "https://savvysphere-academy.statelyberet16.chatgpt.site/";

export default function Home() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-12">
      <header className="border-b border-line py-6 sm:py-8">
        <p className="text-sm font-semibold tracking-widest uppercase">SavvySphere Academy</p>
      </header>
      <main className="flex flex-1 items-center py-16 sm:py-24">
        <div className="max-w-3xl">
          <h1 className="font-display text-5xl leading-tight tracking-tight sm:text-7xl">
            Learning platform
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
            The learning platform is in development. Visit SavvySphere Academy for current programme
            information and enquiries.
          </p>
          <a
            href={academyWebsite}
            className="mt-8 inline-flex min-h-12 items-center rounded-md bg-plum px-5 py-3 font-semibold text-white hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-plum"
          >
            Visit SavvySphere Academy
          </a>
        </div>
      </main>
    </div>
  );
}
