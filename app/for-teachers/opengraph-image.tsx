import { ImageResponse } from 'next/og';

import { PickMark } from '@/components/shared/BrandMark';
import messages from '@/messages/pl.json';

// The link preview in SMS and WhatsApp. Polish: that is who it is sent to.
const HEADLINE = messages.ForTeachers.hero.headline.replace(/<\/?em>/g, '');

export const alt = HEADLINE;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    <div tw="flex h-full w-full flex-col justify-between bg-stone-100 p-20 text-stone-900">
      <div tw="flex items-center">
        <div tw="mr-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-amber-600">
          <PickMark size={60} stroke="white" />
        </div>
        <span tw="text-5xl">Strummy</span>
      </div>
      <div tw="flex text-7xl leading-tight">{HEADLINE}</div>
      <div tw="flex text-3xl text-amber-800">{messages.ForTeachers.hero.eyebrow}</div>
    </div>,
    size
  );
}
