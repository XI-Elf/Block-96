// Block-96 road network logic. Data lives in road_network.json (canonical, editable) and is loaded as window.B96_ROAD_DATA by modules/loader.js.
// Keep independent of building definitions.
(function(){'use strict';
const N=window.B96_ROAD_DATA;
if(!N) throw Error('road_network.json must be loaded (modules/loader.js) before road_network.js');
const W=window.B96_WORLD;
if(!W) throw Error('world15.json must be loaded before road_network.js');
W.road=N.road;W.roadRle=N.roadRle;W.roadSamples=N.roadSamples;
const base=N.roadRle.map(r=>r.slice());
N.reset=function(){W.roadRle=base.map(r=>r.slice());W.roadSamples=N.roadSamples;};
N.districtRoads=function(id){const d=N.districts.find(v=>v.id===id);if(!d)return null;
const inside=(x,y)=>{let c=false,p=d.poly;for(let i=0,j=p.length-1;i<p.length;j=i++){
const a=p[i],b=p[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;
}return c;};
const raster=[];const rows=W.roadRle;
for(let y=0;y<rows.length;y++){let out=[],on=-1;for(let x=0;x<Math.ceil(N.mapWidth/2);x++){
const row=rows[y];let hit=false;for(let i=0;i<row.length;i+=2)if(x>=row[i]&&x<row[i+1]){hit=true;break;}
const inDistrict=hit&&inside(x*2+1,y*2+1);if(inDistrict&&on<0)on=x;
if(!inDistrict&&on>=0){out.push(on,x);on=-1;}}
if(on>=0)out.push(on,Math.ceil(N.mapWidth/2));raster.push(out);}
return {id,name:d.name,roadRle:raster,roadSamples:W.roadSamples.filter(p=>inside(p[0]/(W.mPerPx||1),p[1]/(W.mPerPx||1)))};};
window.B96_ROAD_NETWORK=N;
})();