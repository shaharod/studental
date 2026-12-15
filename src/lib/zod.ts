/**
 * The ONE way to import zod in this app: `import { z } from "@/lib/zod"` (eslint forbids "zod").
 *
 * jitless: zod's speed trick tries `new Function("")` the moment a schema is built. Under the
 * strict security policy (CSP, src/lib/security/headers.ts) the browser blocks and reports that
 * try. Switching it off here, before any schema exists anywhere, keeps the reports clean. (Setting
 * it in one random file is too late: another file may build its schemas first.)
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
