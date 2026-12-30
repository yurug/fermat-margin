// Independent implementation of the key hash, used as a test oracle.
import { encodeExpr } from '@taquito/utils';
export const encodeKey = (hex) => encodeExpr('050a00000020' + hex);
