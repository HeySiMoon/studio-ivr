import { ITunesTrack } from '../types/ivr';

interface ITunesSearchResponse {
  resultCount: number;
  results: Array<{
    trackId?: number;
    trackName?: string;
    artistName?: string;
    collectionName?: string;
    artworkUrl100?: string;
    previewUrl?: string;
    trackTimeMillis?: number;
  }>;
}

export async function searchItunesTracks(query: string, limit = 5): Promise<ITunesTrack[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&entity=song&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Errore ricerca iTunes (${response.status})`);
  }

  const data = (await response.json()) as ITunesSearchResponse;
  return (data.results ?? [])
    .filter((item) => Boolean(item.previewUrl))
    .map((item, idx) => ({
      trackId: item.trackId ?? idx,
      trackName: item.trackName || 'Brano sconosciuto',
      artistName: item.artistName || 'Artista sconosciuto',
      collectionName: item.collectionName || '',
      artworkUrl100: item.artworkUrl100 || '',
      previewUrl: item.previewUrl || '',
      trackTimeMillis: item.trackTimeMillis,
    }));
}

export async function downloadItunesPreview(previewUrl: string): Promise<{ bytes: Uint8Array; extension: string }> {
  const response = await fetch(previewUrl);
  if (!response.ok) {
    throw new Error(`Impossibile scaricare l'anteprima iTunes (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  const cleanUrl = previewUrl.split('?')[0].toLowerCase();
  const extension = cleanUrl.endsWith('.mp3') ? 'mp3' : 'm4a';
  return {
    bytes: new Uint8Array(buffer),
    extension,
  };
}
