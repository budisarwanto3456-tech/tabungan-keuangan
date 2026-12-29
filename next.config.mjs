// Keep the public entry point and manifest fresh during PWA routing updates.
export default {
  images:{unoptimized:true},
  async headers(){
    return [
      {source:'/',headers:[{key:'Cache-Control',value:'no-store, max-age=0, must-revalidate'}]},
      {source:'/manifest.webmanifest',headers:[{key:'Cache-Control',value:'no-store, max-age=0, must-revalidate'}]},
      {source:'/sw.js',headers:[{key:'Cache-Control',value:'no-cache, max-age=0, must-revalidate'}]}
    ];
  }
};
