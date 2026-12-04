import Avatar from './Avatar';
import LevelBadge from './LevelBadge';
import type { FeedRow } from '../lib/types';

export default function Reveal({ c, onDone }: { c: FeedRow; onDone: () => void }) {
  return (
    <div className="reveal" role="dialog" aria-label="Estrazione">
      <div className="wave" />
      <div className="title">🏊 Estrazione della settimana</div>
      <div className="pair">
        <div className="fighter left">
          <Avatar path={c.p1_photo} name={c.p1_nickname ?? '?'} size={104} />
          {c.p1_nickname}
          <LevelBadge level={c.p1_level} />
        </div>
        <div className="vs">VS</div>
        <div className="fighter right">
          <Avatar path={c.p2_photo} name={c.p2_nickname ?? '?'} size={104} />
          {c.p2_nickname}
          <LevelBadge level={c.p2_level} />
        </div>
      </div>
      <div className="race">50 stile libero</div>
      <button className="btn secondary" onClick={onDone}>
        Vai alla sfida
      </button>
    </div>
  );
}
