import sharp from 'sharp';

/** Entirely invented data, with no connection to the private chat export. */
export const SYNTHETIC_KEY = '14091991';
const note = (text, speaker = 'Tokoh Fiksi A') => ({
  date: '8 Juni 2040', speaker, text, kind: 'paraphrase',
  context: 'Contoh fiksi untuk menguji permainan, bukan kutipan percakapan nyata.',
});

export const SYNTHETIC_CHAPTER_TWO = {
  version: 1,
  title: 'Laci Contoh Fiksi',
  intro: 'Lima benda rekaan untuk mencoba lima cara bermain.',
  people: ['Tokoh Fiksi A', 'Tokoh Fiksi B'],
  rangeLabel: 'Semua materi di sini adalah contoh fiksi.',
  activities: [
    { title: 'Rakit Kalimat', blurb: 'Potongan kata rekaan.' },
    { title: 'Pilah Pesan', blurb: 'Gelembung contoh.' },
    { title: 'Pindah Rencana', blurb: 'Sebuah cerita rekaan.' },
    { title: 'Atur Benda', blurb: 'Geser tiga barang.' },
    { title: 'Rangkai Lembar', blurb: 'Tempel tiga kenang-kenangan fiksi.' },
  ],
  words: { rounds: [
    { prompt: 'Di cerita rekaan ini, benda yang melintas adalah…', answer: ['roti', 'bulan', 'melayang'], chips: ['bulan', 'sendok', 'melayang', 'roti'], memory: note('Ada roti bulan yang melayang.') },
    { prompt: 'Kendaraan rekaan berikutnya adalah…', answer: ['kereta', 'kertas'], chips: ['hujan', 'kereta', 'kertas'], memory: note('Kita naik kereta kertas.', 'Tokoh Fiksi B') },
  ] },
  sort: {
    tieRule: 'Contoh aturan: selisih paling banyak dua pesan dianggap hampir sama.',
    cards: [
      { mode: 'count', phrase: 'awan ungu', answer: 0, counts: [9, 2], memory: note('Hitungan ini dibuat khusus untuk pengujian.') },
      { mode: 'count', phrase: 'payung kertas', answer: 2, counts: [3, 4], memory: note('Ini pasangan hitungan contoh yang hampir sama.') },
      { mode: 'quote', phrase: 'Sepatu robot sedang beristirahat.', answer: 1, memory: note('Sepatu robot sedang beristirahat.', 'Tokoh Fiksi B') },
    ],
  },
  story: { scenes: [
    { prompt: 'Kereta kertas berhenti. Ke mana tokoh rekaan beralih?', choices: ['Ke kebun sendok', 'Ke loteng balon', 'Ke menara bantal'], answer: 1, reply: 'Tokoh rekaan memilih loteng balon.', memory: note('Mereka mempertimbangkan loteng balon.') },
    { prompt: 'Balonnya sudah tidur. Apa rencana rekaan berikutnya?', choices: ['Membaca peta awan', 'Mengecat hujan'], answer: 0, reply: 'Mereka memilih membaca peta awan.', memory: note('Peta awan menjadi rencana berikutnya.', 'Tokoh Fiksi B') },
  ] },
  packing: {
    intro: 'Barang dan susunan ini sepenuhnya fiksi untuk permainan.',
    memory: note('Sebuah kotak rekaan diletakkan di sudut tas.'),
  },
  archive: {
    items: [
      { label: 'Kantong Kertas', clue: 'Wadah roti bulan', connection: 'Kantong ini menyimpan roti bulan rekaan.', prop: 'bag', memory: note('Kantong kertas membawa roti bulan.') },
      { label: 'Kotak Kayu', clue: 'Tempat peta awan', connection: 'Kotak ini menyimpan peta awan rekaan.', prop: 'case', memory: note('Peta awan disimpan dalam kotak kayu.') },
      { label: 'Daftar Nada', clue: 'Lagu untuk balon tidur', connection: 'Daftar ini berisi nada rekaan untuk balon.', prop: 'setlist', memory: note('Balon rekaan tidur ditemani daftar nada.') },
    ],
    closing: 'Contoh fiksi: lima benda sudah menjadi satu lembar kecil.',
  },
};

export async function createSyntheticGift(includeChapterTwo = true) {
  const photos = await Promise.all(Array.from({ length: 7 }, async (_, index) => ({
    mime: 'image/webp',
    data: (await sharp({ create: { width: 180, height: 240, channels: 3, background: { r: 110 + index * 12, g: 90 + index * 9, b: 70 + index * 7 } } }).webp().toBuffer()).toString('base64'),
    alt: 'Gambar contoh fiksi untuk pengujian lokal.',
    focalPoint: [50, 50],
  })));
  return {
    version: 1,
    content: { title: 'Album Contoh Fiksi', recipient: 'Tokoh Fiksi A', age: 1, closing: 'Album contoh selesai.', chapters: ['Contoh Pertama', 'Contoh Kedua', 'Contoh Ketiga'] },
    photos,
    ...(includeChapterTwo ? { chapter2: structuredClone(SYNTHETIC_CHAPTER_TWO) } : {}),
  };
}
