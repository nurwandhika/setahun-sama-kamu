export type PropKind = 'bag' | 'bubble' | 'tv' | 'case' | 'note' | 'setlist';

const drawings: Record<PropKind, string> = {
  bag: `
    <path d="M36 45 29 137 129 137 122 45Z" fill="var(--arcade-kraft, #ddccb1)" />
    <path d="m36 45 12-12h62l12 12-8 11H44Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="m44 56-5 69m75-69 5 69M49 33v-8c0-16 12-21 30-21s31 5 31 21v8" />
    <path d="M58 34v-8c0-10 8-13 21-13s22 3 22 13v8" />
    <path d="m30 137 13-12h75l11 12M54 70h53M57 77h43" opacity=".5" />
    <path d="m69 82 49 6-7 60-6-5-6 4-6-5-6 4-6-5-6 4-6-5-7 3Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="m79 92 28 4m-29 5 25 3m-26 6 13 2" opacity=".5" />
    <circle cx="80" cy="121" r="2" fill="currentColor" stroke="none" />
    <circle cx="98" cy="123" r="2" fill="currentColor" stroke="none" />
    <path d="M81 131q7 6 13 1m-27-12-9 5m54 1 8 6" />`,
  bubble: `
    <path d="M24 26h101c9 0 15 7 15 16v54c0 9-7 15-15 15H76l-26 25 4-25H24c-9 0-15-6-15-15V42c0-9 6-16 15-16Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="M27 41h91M27 48h61" opacity=".24" />
    <circle cx="52" cy="72" r="3" fill="currentColor" stroke="none" />
    <circle cx="78" cy="72" r="3" fill="currentColor" stroke="none" />
    <circle cx="104" cy="72" r="3" fill="currentColor" stroke="none" />
    <path d="m113 104 17 12-2-14m-3-69 9 5" opacity=".5" />
    <path d="m37 141 6 8m10-10 2 10m-31-18-8 2" />`,
  tv: `
    <path d="m48 24 26 17 26-18M43 137l-4 10m67-10 4 10" />
    <rect x="12" y="41" width="123" height="95" rx="8" fill="var(--arcade-kraft, #ddccb1)" />
    <path d="M29 52h74c4 0 6 3 6 7v60c0 4-2 6-6 6H29c-4 0-6-2-6-6V59c0-4 2-7 6-7Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="m33 65 12-5m-12 13 23-12M33 113h66" opacity=".35" />
    <path d="m43 98 9-12 12 6 15-19 12 9" />
    <circle cx="120" cy="61" r="4" />
    <path d="M117 78h6m-6 6h6m-6 6h6" />
    <g transform="rotate(12 131 112)">
      <rect x="115" y="77" width="30" height="75" rx="6" fill="var(--arcade-sheet, #fffaf1)" />
      <circle cx="124" cy="90" r="2" fill="currentColor" stroke="none" />
      <circle cx="136" cy="90" r="2" fill="currentColor" stroke="none" />
      <path d="M126 98q5 4 9-1" />
      <circle cx="130" cy="114" r="7" />
      <path d="M125 130h2m6 0h2m-10 8h2m6 0h2m-19-18-6 4m40-6 5-4" />
    </g>`,
  case: `
    <path d="M51 31v-7c0-6 4-9 10-9h38c6 0 10 3 10 9v7m-47 0v-5h36v5" />
    <rect x="17" y="32" width="126" height="105" rx="14" fill="var(--arcade-kraft, #ddccb1)" />
    <rect x="24" y="39" width="112" height="91" rx="10" stroke-dasharray="3 5" opacity=".55" />
    <path d="M17 70h126M80 70v13m-6 0h12v12H74Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="M51 88c-9 0-14 21-9 26 4 5 12-5 19-6h37c8 2 14 11 19 6s-1-26-10-26Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="M51 96v10m-5-5h10" />
    <circle cx="103" cy="97" r="2" fill="currentColor" stroke="none" />
    <circle cx="110" cy="104" r="2" fill="currentColor" stroke="none" />
    <circle cx="66" cy="52" r="2" fill="currentColor" stroke="none" />
    <circle cx="91" cy="52" r="2" fill="currentColor" stroke="none" />
    <path d="M72 59q7 6 14 0m-59 79-7 9m111-9 6 9" />`,
  note: `
    <path d="m18 39 45-12 37 12 42-11v96l-42 11-37-12-45 12Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="M63 27v96m37-84v96" stroke-dasharray="4 5" opacity=".55" />
    <path d="m27 56 25-7m-25 17 25-7m-25 17 18-5m27-16 18 5m-18 7 18 5m20-14 22-6m-22 17 22-6m-22 17 15-4" opacity=".45" />
    <path d="m29 96 13-12 10 8-12 15Zm83-1 16-5 2 17-17 5Z" fill="var(--arcade-kraft, #ddccb1)" />
    <path d="m72 94 9-4 9 7-4 11-11-2Z" />
    <path d="m14 20 2-8m-7 12-7-2m132 116 6 8m2-15 10 1" />`,
  setlist: `
    <path d="M38 15h86v129l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-7-5-9 5Z" fill="var(--arcade-sheet, #fffaf1)" />
    <path d="M47 31h68m-68 8h36M50 85h61m-61 13h61m-61 13h43" opacity=".4" />
    <path d="M77 70V49l24-4v20M77 54l24-4" />
    <ellipse cx="71" cy="72" rx="6" ry="4" fill="currentColor" />
    <ellipse cx="95" cy="67" rx="6" ry="4" fill="currentColor" />
    <path d="m27 29-8-5m8 18-11 1m111 65 10 4m-10 6 7 8" />
    <path d="M52 15V7h26v8" fill="var(--arcade-kraft, #ddccb1)" />`,
};

/** Original paper props. Labels and memory text are supplied by the decrypted UI. */
export function prop(kind: PropKind, className = ''): string {
  const safeClass = className.replace(/[^a-zA-Z0-9 _-]/g, '');
  return `<svg class="arcade-prop ${safeClass}" viewBox="0 0 160 160" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawings[kind]}</svg>`;
}
