import {createCommunityStore} from './communities.js';
export function createCommunityHandler({store=createCommunityStore(),now=()=>new Date()}={}) {
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store, max-age=0');
  if(req.method!=='GET')return res.status(405).json({error:'Método no permitido'});
  try{const c=await store.current(now());if(!c)throw Error('COMMUNITY_NOT_CONFIGURED');return res.redirect(302,c.invite_url);}
  catch{return res.status(503).send('El enlace de la comunidad está en preparación. Volvé a intentar en unos minutos.');}
 };
}
export default createCommunityHandler();
