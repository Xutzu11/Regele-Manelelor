import type { AdminCatalogAlbumStat, AdminCatalogResponse } from '@regele/shared';

export type CatalogGroupFilter = 'all' | 'general_themes' | 'era' | 'artist';

interface AdminCatalogTabProps {
  catalogData: AdminCatalogResponse;
  catalogGroup: CatalogGroupFilter;
  onCatalogGroupChange: (group: CatalogGroupFilter) => void;
}

export function AdminCatalogTab({
  catalogData,
  catalogGroup,
  onCatalogGroupChange,
}: AdminCatalogTabProps) {
  const generalThemes = catalogData.albums.filter(
    (a) => a.category === 'all' || a.category === 'mood' || a.category === 'curated'
  );
  const eras = catalogData.albums.filter((a) => a.category === 'era');
  const artists = catalogData.albums
    .filter((a) => a.category === 'artist')
    .sort((a, b) => b.totalCount - a.totalCount);

  const sections: Array<{
    key: CatalogGroupFilter;
    title: string;
    items: AdminCatalogAlbumStat[];
  }> = [
    { key: 'general_themes', title: 'General & Tematice', items: generalThemes },
    { key: 'era', title: 'Epoci', items: eras },
    { key: 'artist', title: `Artiști (${artists.length})`, items: artists },
  ];

  return (
    <div className="space-y-4">
      <div className="card-royal-glow flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Toate'],
              ['general_themes', 'General & Tematice'],
              ['era', 'Epoci'],
              ['artist', `Artiști (${artists.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onCatalogGroupChange(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                catalogGroup === key
                  ? 'border border-[#F5C542]/45 bg-[#F5C542]/20 text-[#FCE38A]'
                  : 'border border-white/10 bg-black/35 text-[#C8B998]/75 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-semibold text-[#C8B998]/70">
          Hituri: 20% (min 30, max 1.000) · Mediu: 40% (min 45, max 2.500)
        </span>
      </div>

      {sections
        .filter((sec) => catalogGroup === 'all' || catalogGroup === sec.key)
        .map((sec) => (
          <div key={sec.key} className="card-royal-glow overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/10 bg-black/35 px-4 py-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#FCE38A]">
                {sec.title}
              </h2>
              <span className="text-[11px] font-semibold text-[#C8B998]/65">
                {sec.items.length} intrări
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/8 bg-black/20 text-[10px] font-extrabold uppercase tracking-wider text-[#C8B998]/70">
                    <th className="px-4 py-2.5">Album / Artist</th>
                    <th className="px-3 py-2.5 text-right text-[#FCE38A]">Hituri</th>
                    <th className="px-3 py-2.5 text-right text-purple-200">Mediu</th>
                    <th className="px-4 py-2.5 text-right text-[#FBF7EE]">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {sec.items.map((item) => (
                    <tr
                      key={item.slug}
                      className={`transition-colors hover:bg-white/[0.03] ${
                        item.slug === 'toate-piesele' ? 'bg-[#F5C542]/[0.06]' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-bold text-[#FBF7EE]">{item.name}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#FCE38A] tabular-nums">
                        {item.hitsCount.toLocaleString('ro-RO')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-purple-200/90 tabular-nums">
                        {item.mediumCount.toLocaleString('ro-RO')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-extrabold text-[#FBF7EE] tabular-nums">
                        {item.totalCount.toLocaleString('ro-RO')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
    </div>
  );
}
