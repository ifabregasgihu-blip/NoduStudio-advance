import graphicsApi from './apis/graphics.js';
import labsApi from './apis/labs.js';
import projectsApi from './apis/projects.js';
import pintarStudio from './studio.js';

const APIS = new Map([
  ['graphics', graphicsApi],
  ['labs', labsApi],
  ['projects', projectsApi]
]);

export default {
  name: 'engine',
  deps: ['archivos', 'creador'],
  init(app) {
    const instances = new Map([...APIS].map(([name, api]) => [name, api.init(app)]));
    return {
      list: () => [...instances.keys()],
      has: name => instances.has(name),
      studio: pintarStudio.bind(null, instances.get('projects')),
      api(name) {
        const api = instances.get(name);
        if (!api) throw new Error(`NoduStudio Engine: API desconocida «${name}»`);
        return api;
      }
    };
  },
  routes: { engine: (el, ctx, app) => app.use('engine').studio(el, ctx, app) }
};
