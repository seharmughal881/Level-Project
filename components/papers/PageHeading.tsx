import Link from "next/link";

export default function PageHeading({
  title,
  accent,
  subtitle,
  crumbs,
}: {
  title: string;
  accent?: string;
  subtitle?: string;
  crumbs?: { href: string; label: string }[];
}) {
  return (
    <div className="text-center mb-10">
      {crumbs && crumbs.length > 0 && (
        <nav className="mb-4 text-sm text-gray-500 flex flex-wrap justify-center gap-1">
          {crumbs.map((c, i) => (
            <span key={c.href} className="flex items-center gap-1">
              {i > 0 && <span className="text-gray-300">/</span>}
              <Link href={c.href} className="hover:text-[#2f855a]">
                {c.label}
              </Link>
            </span>
          ))}
        </nav>
      )}
      <h1 className="text-4xl font-bold">
        <span className="text-emerald-600">{title}</span>
        {accent && <> <span className="text-green-500">{accent}</span></>}
      </h1>
      <div className="mt-2 flex justify-center">
        <span className="h-1 w-20 bg-black" />
        <span className="h-1 w-20 bg-green-500" />
      </div>
      {subtitle && <p className="mt-4 text-gray-600">{subtitle}</p>}
    </div>
  );
}
