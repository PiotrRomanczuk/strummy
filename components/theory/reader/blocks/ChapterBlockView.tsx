import { BarsBlock } from './BarsBlock';
import type { ChapterBlock } from './chapter-blocks.helpers';
import { CheckBlock } from './CheckBlock';
import { ChordBlock } from './ChordBlock';
import { StrumBlock } from './StrumBlock';

/** The component a parsed music block is drawn with. */
export const ChapterBlockView = ({ block }: { block: ChapterBlock }) => {
  switch (block.kind) {
    case 'bars':
      return <BarsBlock keys={block.keys} degrees={block.degrees} />;
    case 'chord':
      return <ChordBlock voicings={block.voicings} />;
    case 'strum':
      return <StrumBlock metre={block.metre} strokes={block.strokes} />;
    case 'check':
      return <CheckBlock question={block.question} answer={block.answer} />;
  }
};
