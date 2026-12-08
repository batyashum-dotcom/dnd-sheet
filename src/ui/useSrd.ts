import { useEffect, useState } from 'react';
import { loadSrd, srdIfLoaded, type Srd } from '../content/srd';
import type { Edition } from '../model/schema';

/** Справочник SRD редакции: undefined, пока грузится (или если загрузить не удалось). */
export function useSrd(edition: Edition | undefined): Srd | undefined {
  const [srd, setSrd] = useState<Srd | undefined>(() => (edition ? srdIfLoaded(edition) : undefined));
  useEffect(() => {
    if (!edition) return setSrd(undefined);
    const ready = srdIfLoaded(edition);
    if (ready) return setSrd(ready);
    let alive = true;
    setSrd(undefined);
    loadSrd(edition).then((s) => alive && setSrd(s), () => {});
    return () => { alive = false; };
  }, [edition]);
  return srd;
}
