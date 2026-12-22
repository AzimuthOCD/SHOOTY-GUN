// What coins can buy. All of it is for looks: nothing here changes how a shot flies or hits.
import type { SkinSlot } from './storage';

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  /** Main colour. 'rainbow' cycles through all of them. */
  color: string;
}

export const SHOP: { slot: SkinSlot; title: string; items: ShopItem[] }[] = [
  {
    slot: 'ball',
    title: 'CANNONBALLS',
    items: [
      { id: 'iron', name: 'IRON', price: 0, color: '#9aa0ab' },
      { id: 'gumball', name: 'GUMBALL', price: 100, color: '#ff5fa8' },
      { id: 'slime', name: 'SLIME', price: 100, color: '#5fe03a' },
      { id: 'lava', name: 'LAVA', price: 250, color: '#ff5a1f' },
      { id: 'golden', name: 'GOLD', price: 500, color: '#ffc21a' },
    ],
  },
  {
    slot: 'trail',
    title: 'TRAILS',
    items: [
      { id: 'classic', name: 'CLASSIC', price: 0, color: '#ffd76a' },
      { id: 'bubblegum', name: 'PINK', price: 100, color: '#ff6fc0' },
      { id: 'mint', name: 'MINT', price: 100, color: '#4dffb0' },
      { id: 'plasma', name: 'PLASMA', price: 250, color: '#55aaff' },
      { id: 'rainbow', name: 'RAINBOW', price: 600, color: 'rainbow' },
    ],
  },
  {
    slot: 'gun',
    title: 'GUN PAINT',
    items: [
      { id: 'black', name: 'BLACK', price: 0, color: '#1d1f23' },
      { id: 'tan', name: 'DESERT TAN', price: 100, color: '#b8935a' },
      { id: 'red', name: 'FIRE RED', price: 150, color: '#d62839' },
      { id: 'purple', name: 'PURPLE', price: 250, color: '#8a4fff' },
      { id: 'gilded', name: 'GOLD', price: 500, color: '#ffc21a' },
    ],
  },
];

export function skinColor(slot: SkinSlot, id: string) {
  const items = SHOP.find((s) => s.slot === slot)!.items;
  return (items.find((i) => i.id === id) ?? items[0]).color;
}
