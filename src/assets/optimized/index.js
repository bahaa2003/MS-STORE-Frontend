// Generated assets live next to this file (see scripts/optimize-images.mjs).
// Vite fingerprints each import (immutable-cache friendly) and only bundles what is imported.
import logo from './ms-logo.webp';
import digitech from './digitech.webp';
import teamAhmed from './team-ahmed.webp';
import teamKareem from './team-kareem.webp';
import teamBahaa from './team-bahaa.webp';
import coins from './ms-coins.webp';

import slide1w640 from './slide-1-640.webp';
import slide1w960 from './slide-1-960.webp';
import slide1w1280 from './slide-1-1280.webp';
import slide1a640 from './slide-1-640.avif';
import slide1a960 from './slide-1-960.avif';
import slide1a1280 from './slide-1-1280.avif';
import slide2w640 from './slide-2-640.webp';
import slide2w960 from './slide-2-960.webp';
import slide2w1280 from './slide-2-1280.webp';
import slide2a640 from './slide-2-640.avif';
import slide2a960 from './slide-2-960.avif';
import slide2a1280 from './slide-2-1280.avif';
import slide3w640 from './slide-3-640.webp';
import slide3w960 from './slide-3-960.webp';
import slide3w1280 from './slide-3-1280.webp';
import slide3a640 from './slide-3-640.avif';
import slide3a960 from './slide-3-960.avif';
import slide3a1280 from './slide-3-1280.avif';

import chat480 from './chat-apps-480.webp';
import chat960 from './chat-apps-960.webp';
import games480 from './games-charging-480.webp';
import games960 from './games-charging-960.webp';
import cards480 from './buy-cards-480.webp';
import cards960 from './buy-cards-960.webp';

const set = (...pairs) => pairs.map(([url, width]) => `${url} ${width}w`).join(', ');

export const logoImage = logo;
export const digitechImage = digitech;
export const coinsImage = coins;
export const teamImages = { ahmed: teamAhmed, kareem: teamKareem, bahaa: teamBahaa };

const slide = (w640, w960, w1280, a640, a960, a1280) => ({
  image: w1280,
  imageSrcSet: set([w640, 640], [w960, 960], [w1280, 1280]),
  imageAvifSrcSet: set([a640, 640], [a960, 960], [a1280, 1280]),
  imageWidth: 1280,
  imageHeight: 533,
});

/** Spread into a hero slide: { id, ...heroSlideImages[0], title } */
export const heroSlideImages = [
  slide(slide1w640, slide1w960, slide1w1280, slide1a640, slide1a960, slide1a1280),
  slide(slide2w640, slide2w960, slide2w1280, slide2a640, slide2a960, slide2a1280),
  slide(slide3w640, slide3w960, slide3w1280, slide3a640, slide3a960, slide3a1280),
];

const category = (small, large, w, h) => ({ image: large, imageSrcSet: set([small, 480], [large, 960]), imageWidth: w, imageHeight: h });
export const categoryImages = {
  apps: category(chat480, chat960, 960, 640),
  games: category(games480, games960, 960, 640),
  cards: category(cards480, cards960, 960, 640),
};
