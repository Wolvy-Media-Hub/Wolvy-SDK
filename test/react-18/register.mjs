// node --import ./test/react-18/register.mjs: every `react` and `react-dom` import and require, from
// the tests and from @wolvy/player-react alike, resolves to the React 18 installed in test/react-18/.
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const local = createRequire(new URL('./package.json', import.meta.url));
const { version } = local('react/package.json');
if (!version.startsWith('18.')) {
  throw new Error(`test/react-18 resolves React ${version}, not 18. Run npm install in the repository root.`);
}

let inside = false; // local.resolve() runs these hooks too
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (inside || !/^react(-dom)?(\/|$)/.test(specifier)) return nextResolve(specifier, context);
    inside = true;
    try {
      return { url: pathToFileURL(local.resolve(specifier)).href, format: 'commonjs', shortCircuit: true };
    } finally {
      inside = false;
    }
  },
});
