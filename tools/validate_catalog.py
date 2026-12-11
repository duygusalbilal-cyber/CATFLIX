"""Validate the catalog artifacts before staging them for publication."""
import json
import re
from datetime import datetime
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'data'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read(name):
    doc = json.loads((root / f'{name}.json').read_text(encoding='utf-8'))
    datetime.fromisoformat(doc['generated'])
    return doc


def validate():
    youtube = read('youtube')
    collections = youtube['collections']
    require(isinstance(collections, dict) and collections, 'YouTube: koleksiyon yok')
    require(isinstance(youtube['categories'], list), 'YouTube: kategori listesi geçersiz')
    for collection in collections.values():
        videos = collection['videos']
        require(isinstance(videos, list), 'YouTube: video listesi geçersiz')
        for video in videos:
            require(re.fullmatch(r'[\w-]{11}', video['id'], re.ASCII) and video['t'], 'YouTube: geçersiz video kaydı')
    require(any(c['videos'] for c in collections.values()), 'YouTube: video yok')

    live = read('live')
    require(isinstance(live['channels'], list) and live['channels'], 'Canlı TV: kanal yok')
    for channel in live['channels']:
        require(bool(channel['id'] and channel['n'] and channel['src']), 'Canlı TV: eksik kanal kaydı')
    epg = read('epg')
    require(isinstance(epg['ch'], dict) and epg['ch'], 'EPG: program yok')

    cinema = read('sinema')
    require(isinstance(cinema['films'], dict) and cinema['films'], 'Sinema: içerik yok')
    require(isinstance(cinema['sections'], dict) and cinema['sections'], 'Sinema: bölüm yok')
    for section in cinema['sections'].values():
        require(isinstance(section, list) and all(item in cinema['films'] for item in section), 'Sinema: geçersiz içerik referansı')

    report = read('report')
    require(isinstance(report['sources'], dict) and isinstance(report['warnings'], list), 'Derleme raporu geçersiz')


if __name__ == '__main__':
    try:
        validate()
    except (ValueError, TypeError, KeyError, OSError) as error:
        raise SystemExit(f'Katalog doğrulaması başarısız: {error}') from None
    print('Katalog doğrulandı.')
