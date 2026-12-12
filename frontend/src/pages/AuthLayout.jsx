// Split screen for Login and Register: a photo on one side, the form on the other.
export default function AuthLayout({ image, heading, children }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <img src={image} alt="" className="hero-media absolute inset-0 h-full w-full object-cover opacity-80" fetchPriority="high" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-paper">
          <p className="font-display text-7xl leading-[0.9] font-black">
            <span className="hero-line"><span style={{ '--i': 0 }}>Your seat</span></span>{' '}
            <span className="hero-line"><span style={{ '--i': 1 }}>is waiting.</span></span>
          </p>
          <p className="hero-meta mt-4 max-w-sm text-paper/80">
            Concerts, conferences, matches and plays across India. Pick a show, choose your tickets, done.
          </p>
        </div>
      </div>
      <div className="flex flex-col px-6 py-10 sm:px-12">
        <p className="flex items-center gap-2 font-display text-2xl font-extrabold">
          <span aria-hidden="true" className="brand-mark" />
          Stub
        </p>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-5xl font-extrabold">{heading}</h1>
          {children}
        </div>
      </div>
    </main>
  )
}
