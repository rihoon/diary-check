// ============================================================
// 리훈 다이어리 오타체크 엔진 (PDF 텍스트+좌표 기반, 무결달력 대조)
// 브라우저/Node 공용. 입력: pages[{num,w,h,tokens:[{t,x,y,size}]}] (y=위에서 아래)
// ============================================================
(function(root){
"use strict";

// ---------- 달력 유틸 ----------
function pad2(n){return (n<10?"0":"")+n;}
function K(y,m,d){return y+"-"+pad2(m)+"-"+pad2(d);}
function dim(y,m){return new Date(y,m,0).getDate();}
function dow(y,m,d){return new Date(y,m-1,d).getDay();} // 0=일
var DOW_CHAR=["S","M","T","W","T","F","S"]; // 일월화수목금토
var TERMS={"소한":1,"대한":1,"입춘":1,"우수":1,"경칩":1,"춘분":1,"청명":1,"곡우":1,"입하":1,"소만":1,"망종":1,"하지":1,"소서":1,"대서":1,"입추":1,"처서":1,"백로":1,"추분":1,"한로":1,"상강":1,"입동":1,"소설":1,"대설":1,"동지":1};

function makeCtx(moogyul, year){
  var data=moogyul[year];
  if(!data) throw new Error("무결달력 데이터 없음: "+year);
  return {
    year:year, cal:data.cal, lun:data.lun,
    info:function(y,m,d){return this.cal[K(y,m,d)]||null;},
    lunar:function(y,m,d){return this.lun[K(y,m,d)]||null;}
  };
}

// ---------- 토큰 전처리 ----------
function mergeTokens(tokens){
  // 같은 줄에서 바짝 붙은 조각 결합 ("음"+"11.23" 등)
  var ts=tokens.slice().sort(function(a,b){return (a.y-b.y)||(a.x-b.x);});
  var out=[];
  for(var i=0;i<ts.length;i++){
    var t=ts[i];
    if(!t.t||!String(t.t).replace(/\s+/g,"").length)continue;
    t={t:String(t.t),x:t.x,y:t.y,size:t.size||8,w:t.w||0};
    var last=out[out.length-1];
    if(last && Math.abs(last.y-t.y)<Math.max(last.size,t.size)*0.4){
      var gap=t.x-(last.x+(last.w||approxW(last)));
      if(gap>-1 && gap<Math.max(last.size,t.size)*0.45){
        last.t+=t.t; last.w=(t.x+(t.w||approxW(t)))-last.x; continue;
      }
    }
    out.push(t);
  }
  for(var i=0;i<out.length;i++){out[i].t=out[i].t.replace(/^\s+|\s+$/g,"");}
  return out;
}
function approxW(t){return t.t.length*t.size*0.55;}

function lineGroups(tokens,tolF){
  tolF=tolF||0.5;
  var lines=[];var cur=null;
  var ts=tokens.slice().sort(function(a,b){return (a.y-b.y)||(a.x-b.x);});
  for(var i=0;i<ts.length;i++){var t=ts[i];
    if(cur && Math.abs(cur.y-t.y)<Math.max(cur.size,t.size)*tolF){cur.items.push(t);}
    else{cur={y:t.y,size:t.size,items:[t]};lines.push(cur);}
  }
  for(var i=0;i<lines.length;i++)lines[i].items.sort(function(a,b){return a.x-b.x;});
  return lines;
}

// ---------- 이슈 수집기 ----------
function Collector(){
  this.issues=[];this.stats={};
}
Collector.prototype.add=function(sev,page,msg,rect){
  this.issues.push({sev:sev,page:page,msg:msg,rect:rect||null});
};
Collector.prototype.count=function(key){this.stats[key]=(this.stats[key]||0)+1;};

// ---------- 1) 월 라벨 감지 + 월 시퀀스 ----------
function detectMonthLabel(page){
  // 페이지에서 가장 큰 폰트의 단독 숫자(1~12)
  var best=null;
  for(var i=0;i<page.tokens.length;i++){var t=page.tokens[i];
    if(!/^([1-9]|1[0-2])$/.test(t.t))continue;
    if(!best||t.size>best.size)best=t;
  }
  if(best && best.size>=14) return {m:parseInt(best.t,10),tok:best};
  return null;
}

// ---------- 2) 주간형 트리플 검사 (날짜+요일문자+주석) ----------
function checkTriples(page,ctx,pageY,pageM,col){
  var lines=lineGroups(page.tokens);
  var found=0;
  for(var li=0;li<lines.length;li++){var its=lines[li].items;
    for(var i=0;i<its.length;i++){var t=its[i];
      var dNum=null,nextYear=false;
      if(/^([1-9]|[12]\d|3[01])$/.test(t.t))dNum=parseInt(t.t,10);
      else if(/^(1[0-2]|[1-9])\.([1-9]|[12]\d|3[01])$/.test(t.t)){ // 익년 "1.1"
        var mm=t.t.split(".");dNum=parseInt(mm[1],10);nextYear=true;var nyM=parseInt(mm[0],10);
      }
      if(dNum===null)continue;
      // 다음 토큰 = 요일 문자?
      var dowTok=its[i+1];
      if(!dowTok||!/^[MTWFS]$/.test(dowTok.t))continue;
      if(dowTok.x-t.x>t.size*6)continue;
      found++;
      var y=nextYear?(pageM===12?pageY+1:pageY):pageY;
      var m=nextYear?1:pageM;
      if(nextYear)m=parseInt(t.t.split(".")[0],10);
      // 요일 검증
      var realDow=dow(y,m,dNum);
      if(DOW_CHAR[realDow]!==dowTok.t){
        col.add("오류",page.num,y+"년 "+m+"월 "+dNum+"일의 요일이 '"+dowTok.t+"'로 표기 (실제: '"+DOW_CHAR[realDow]+"', "+["일","월","화","수","목","금","토"][realDow]+"요일)",
          {x:t.x,y:lines[li].y-t.size,w:(dowTok.x-t.x)+dowTok.size*2,h:t.size*1.6});
      }
      // 주석(음력/공휴일명) 검증
      var ann=its[i+2];
      if(ann && ann.x-dowTok.x<t.size*8){
        verifyAnnotation(ann,y,m,dNum,ctx,col,page,lines[li]);
        i+=2;
      } else i+=1;
    }
  }
  return found;
}
function normTxt(s){return String(s).replace(/[\s,()]+/g,"");}
function verifyAnnotation(ann,y,m,d,ctx,col,page,line){
  var txt=ann.t.replace(/\s+/g,"");
  var rect={x:ann.x,y:line.y-ann.size,w:approxW(ann)+2,h:ann.size*1.8};
  var lm=txt.match(/^음(\d{1,2})\.(\d{1,2})$/);
  var info=ctx.info(y,m,d);
  var realLun=ctx.lunar(y,m,d);
  if(lm){
    // 음력 표기 → 실제 음력과 대조
    if(realLun===null){col.count("음력미검증");return;}
    var shown=parseInt(lm[1],10)+"."+parseInt(lm[2],10);
    if(shown!==realLun){
      col.add("오류",page.num,y+"년 "+m+"월 "+d+"일 음력 표기 '음"+shown+"' (실제: 음"+realLun+")",rect);
    }
    // 음력이 표기됐는데 그날 공휴일/절기가 있어야 하는 경우 → 의심
    if(info&&info.it.length>0){
      var nonLun=[];for(var i=0;i<info.it.length;i++){if(!/^\(음[\d.]+\)$/.test(info.it[i]))nonLun.push(info.it[i]);}
      if(nonLun.length>0)col.add("의심",page.num,y+"년 "+m+"월 "+d+"일: 음력만 표기됨 — 무결달력엔 '"+nonLun.join(", ")+"' 있음",rect);
    }
    return;
  }
  // 명칭(공휴일/절기/기념일) → 그날 items와 대조
  if(/[가-힣]/.test(txt)||/^\d+\.\d+[가-힣]+/.test(txt)){
    if(!info){col.count("달력범위밖");return;}
    var normAnn=normTxt(txt);
    var ok=false;
    for(var i=0;i<info.it.length;i++){
      var cand=normTxt(info.it[i]);
      if(cand===normAnn||cand.indexOf(normAnn)>=0||normAnn.indexOf(cand)>=0){ok=true;break;}
      // 문자 정렬 비교 (개행/순서 재배치 허용: "(음1.15)정월대보름")
      if(cand.split("").sort().join("")===normAnn.split("").sort().join("")){ok=true;break;}
    }
    if(!ok&&TERMS[normAnn]===1)ok=false; // 절기인데 items에 없으면 아래에서 오류
    if(!ok){
      col.add("오류",page.num,y+"년 "+m+"월 "+d+"일에 '"+ann.t+"' 표기 — 무결달력엔 "+(info.it.length?("'"+info.it.join(", ")+"'"):"(아무것도 없음)"),rect);
    }
  }
}

// ---------- 3) 그리드(월간/미니/연간) 검사 ----------
function extractRuns(page){
  var lines=lineGroups(page.tokens,0.9); // 겹침 오버레이(24/31)를 본행에 흡수
  var runs=[];
  for(var li=0;li<lines.length;li++){var its=lines[li].items;
    var cur=null;
    for(var i=0;i<its.length;i++){var t=its[i];
      if(!/^([1-9]|[12]\d|3[01])$/.test(t.t)){
        // 공휴일명/음력/요일 라벨은 날짜 시퀀스를 끊지 않음 (월간 셀 라벨)
        var s=t.t.replace(/\s+/g,"");
        if(/[가-힣]/.test(s)||/^\(?음[\d.]+\)?$/.test(s)||/^[SMTWF]$/.test(s)||/^(SUN|MON|TUE|WED|THU|FRI|SAT)$/.test(s))continue;
        cur=null;continue;
      }
      var n=parseInt(t.t,10);
      if(cur){
        var gap=t.x-cur.lastX;
        // 첫 연결은 넉넉히(최대 120pt) 허용해 실제 셀 간격을 학습, 이후엔 학습값의 2.6배까지
        var limit=(cur.days.length===1)?120:cur.avgGap*2.6;
        if(n===cur.last+1&&gap>0&&gap<limit){
          if(cur.days.length===1)cur.avgGap=gap;
          else cur.avgGap=(cur.avgGap*(cur.days.length-1)+gap)/cur.days.length;
          cur.days.push(n);cur.xs.push(t.x);cur.sizes.push(t.size);
          cur.last=n;cur.lastX=t.x;continue;
        }
      }
      cur={y:lines[li].y,days:[n],xs:[t.x],sizes:[t.size],last:n,lastX:t.x,avgGap:t.size*2.2};
      runs.push(cur);
    }
  }
  // 1개짜리 run은 그리드 조립에서만 사용
  return runs;
}
function assembleGrids(runs){
  // x범위 겹침 + 시퀀스 연속(다음 run 시작 == 이전 끝+1)으로 세로 연결
  var used=[];for(var i=0;i<runs.length;i++)used.push(false);
  var grids=[];
  for(var i=0;i<runs.length;i++){
    if(used[i])continue;
    if(runs[i].days[0]!==1)continue; // 그리드는 1로 시작
    var g={rows:[runs[i]],minX:Math.min.apply(null,runs[i].xs),maxX:Math.max.apply(null,runs[i].xs)};
    used[i]=true;
    var last=runs[i];
    var guard=0;var rowGap=null;
    while(guard++<10){
      var next=null;
      for(var j=0;j<runs.length;j++){
        if(used[j])continue;
        if(runs[j].days[0]!==last.last+1)continue;
        if(runs[j].y<=last.y)continue;
        var gap=runs[j].y-last.y;
        var avgSize=0;for(var s=0;s<last.sizes.length;s++)avgSize+=last.sizes[s];avgSize/=last.sizes.length;
        if(gap>Math.max(48,avgSize*9))continue;   // 행 간 갭 상한: 글자크기 비례 (크로스 미니 차단 + 월간 큰그리드 허용)
        if(rowGap!==null&&gap>rowGap*1.9)continue; // 기존 행간 대비 급증 차단
        var minX=Math.min.apply(null,runs[j].xs),maxX=Math.max.apply(null,runs[j].xs);
        if(maxX<g.minX-5||minX>g.maxX+5)continue; // x겹침 없음
        if(!next||runs[j].y<next.y)next=runs[j];
      }
      if(!next)break;
      var g2=next.y-last.y;
      if(rowGap===null||g2>rowGap)rowGap=g2;
      g.rows.push(next);used[runs.indexOf(next)]=true;last=next;
      g.minX=Math.min(g.minX,Math.min.apply(null,next.xs));
      g.maxX=Math.max(g.maxX,Math.max.apply(null,next.xs));
    }
    g.total=last.last;
    g.y0=g.rows[0].y;g.y1=last.y;
    grids.push(g);
  }
  return grids;
}
function gridMatchesMonth(g,y,m,weekStartSun){
  // 배치 검증: 1일 요일 기준 행 분할이 실제와 일치?
  if(g.total!==dim(y,m))return false;
  var fw=dow(y,m,1); // 0=일
  var col0=weekStartSun?fw:(fw+6)%7;
  var expRows=[];var row=[];
  for(var d=1;d<=g.total;d++){
    var c=(col0+d-1)%7;
    if(d>1&&c===0){expRows.push(row);row=[];}
    row.push(d);
  }
  expRows.push(row);
  // 겹침 표기(마지막 행이 이전 행과 병합) 허용: 실제 행 수 <= 기대 행 수
  if(g.rows.length>expRows.length)return false;
  for(var r=0;r<g.rows.length;r++){
    var a=g.rows[r].days,b=expRows[r];
    if(a[0]!==b[0])return false;
    if(r<g.rows.length-1&&a.length!==b.length)return false;
    if(a[a.length-1]>b[b.length-1]&&r<expRows.length-1)return false;
  }
  return true;
}
function checkGrids(page,ctx,pageY,pageM,col,isYearPage){
  var runs=extractRuns(page);
  var grids=assembleGrids(runs);
  var n=0;
  for(var i=0;i<grids.length;i++){var g=grids[i];
    if(g.total<28)continue; // 달력 그리드만 (28일 미만은 잡동사니)
    n++;
    // 후보 월 구성
    var cands=[];
    function pushCand(y,m){if(m<1){m+=12;y--;}if(m>12){m-=12;y++;}cands.push([y,m]);}
    if(isYearPage){for(var m=1;m<=12;m++)cands.push([ctx.year,m]);}
    else if(pageM){pushCand(pageY,pageM);pushCand(pageY,pageM-1);pushCand(pageY,pageM+1);}
    else{for(var m=1;m<=12;m++){cands.push([ctx.year,m]);cands.push([ctx.year-1,m]);}}
    var ok=false,okYM=null;
    for(var c=0;c<cands.length;c++){
      if(gridMatchesMonth(g,cands[c][0],cands[c][1],true)||gridMatchesMonth(g,cands[c][0],cands[c][1],false)){ok=true;okYM=cands[c];break;}
    }
    if(!ok){
      col.add("오류",page.num,"달력 그리드(1~"+g.total+"일, "+g.rows.length+"행)가 "+(pageM?(pageY+"년 "+pageM+"월(±1)"):"어느 달")+" 배치와도 일치하지 않음 — 시작 요일/일수/줄바꿈 확인",
        {x:g.minX-3,y:g.y0-10,w:g.maxX-g.minX+20,h:g.y1-g.y0+16});
    } else {
      checkGridAnnotations(page,g,okYM[0],okYM[1],ctx,col);
    }
  }
  return n;
}
// 그리드 셀 주변 텍스트(공휴일명/절기/괄호음력)를 날짜에 매핑해 무결달력과 대조
function checkGridAnnotations(page,g,y,m,ctx,col){
  // 행간 추정
  var rowGap=8;
  if(g.rows.length>1)rowGap=(g.rows[g.rows.length-1].y-g.rows[0].y)/(g.rows.length-1);
  var cellW=8;
  if(g.rows.length>1&&g.rows[1].xs.length>1)cellW=(g.rows[1].xs[g.rows[1].xs.length-1]-g.rows[1].xs[0])/(g.rows[1].xs.length-1);
  for(var i=0;i<page.tokens.length;i++){var t=page.tokens[i];
    var txt=t.t.replace(/\s+/g,"");
    var isAnn=/[가-힣]/.test(txt)||/^\(음\d{1,2}\.\d{1,2}\)$/.test(txt);
    if(!isAnn)continue;
    if(/^[SMTWF일월화수목금토]$/.test(txt))continue;
    if(t.x<g.minX-cellW*0.5||t.x>g.maxX+cellW*1.4)continue;
    if(t.y<g.rows[0].y-rowGap*0.6||t.y>g.rows[g.rows.length-1].y+rowGap*0.9)continue;
    // 행 찾기 (아래로 살짝 처진 라벨 허용)
    var row=null,bd=1e9;
    for(var r=0;r<g.rows.length;r++){var dy=t.y-g.rows[r].y;
      if(dy<-rowGap*0.5)continue;
      var ad=Math.abs(dy);if(ad<bd&&ad<rowGap*0.75){bd=ad;row=g.rows[r];}}
    if(!row)continue;
    // 열 찾기: 라벨은 자기 날짜의 오른쪽에 위치 → 왼쪽에 있는 날짜 중 가장 가까운 것 (자기 셀 폭 이내)
    var day=null,bx=1e9;
    for(var c=0;c<row.xs.length;c++){var dx=t.x-row.xs[c];
      if(dx<-2||dx>cellW*1.05)continue;
      if(dx<bx){bx=dx;day=row.days[c];}}
    if(day===null)continue;
    // 같은 그리드의 날짜 숫자 자신 제외 (숫자만인 토큰)
    if(/^\d{1,2}$/.test(txt))continue;
    verifyAnnotation(t,y,m,day,ctx,col,page,{y:t.y,size:t.size});
  }
}

// ---------- 4) 텍스트 전수 검사 (연도/placeholder/음력유효/퍼지) ----------
function editDist1(a,b){
  var la=a.length,lb=b.length;
  if(Math.abs(la-lb)>1)return false;
  var i=0,j=0,diff=0;
  while(i<la&&j<lb){
    if(a[i]===b[j]){i++;j++;continue;}
    diff++;if(diff>1)return false;
    if(la===lb){i++;j++;}else if(la>lb){i++;}else{j++;}
  }
  diff+=(la-i)+(lb-j);
  return diff===1;
}
function buildDict(ctx){
  var d={};
  function add(t){t=t.replace(/\(음[\d.]+\)/g,"").replace(/[0-9.\s]+/g,"");
    var parts=t.split(",");
    for(var i=0;i<parts.length;i++){var p=parts[i].replace(/[^가-힣]/g,"");if(p.length>=2)d[p]=1;}}
  for(var k in ctx.cal){var it=ctx.cal[k].it;for(var i=0;i<it.length;i++)add(it[i]);}
  var extra=["대체휴일","노동절","크리스마스","정월대보름","부처님오신날","어린이날","어버이날","스승의날","현충일","제헌절","광복절","개천절","한글날","삼일절","신정","설날","추석","국군의날","식목일","독도의날","민주화운동","전쟁일","혁명","오신날","부처님"];
  for(var i=0;i<extra.length;i++)d[extra[i]]=1;
  for(var k in TERMS)d[k]=1;
  return d;
}
function checkTexts(page,ctx,col,dict,dictArr){
  var okY={};okY[ctx.year-1]=1;okY[ctx.year]=1;okY[ctx.year+1]=1;
  var lines=lineGroups(page.tokens);
  for(var li=0;li<lines.length;li++){var its=lines[li].items;
    for(var i=0;i<its.length;i++){var t=its[i];
      var rect={x:t.x,y:lines[li].y-t.size,w:approxW(t)+2,h:t.size*1.8};
      // placeholder
      if(t.t.replace(/\s+/g,"")==="공휴일"){col.add("오류",page.num,"placeholder '공휴일' 잔존",rect);}
      // 이상 연도
      var ym=t.t.match(/(19|20)\d{2}/g);
      if(ym){for(var k=0;k<ym.length;k++){
        if(/^\d+\.\d+$/.test(t.t))continue; // "20.27" 같은 소수 오탐 방지
        if(!okY[parseInt(ym[k],10)])col.add("의심",page.num,"이상 연도 '"+ym[k]+"' ('"+t.t+"')",rect);}}
      // 음력 유효성 (트리플에서 못 잡은 것)
      var lm=t.t.replace(/\s+/g,"").match(/^음(\d{1,2})\.(\d{1,2})$/);
      if(lm){var a=parseInt(lm[1],10),b=parseInt(lm[2],10);
        if(a<1||a>12||b<1||b>30)col.add("오류",page.num,"불가능한 음력 '"+t.t+"'",rect);}
      // 한글 오타 퍼지
      var toks=t.t.match(/[가-힣]{3,8}/g);
      if(toks){for(var k=0;k<toks.length;k++){var tok=toks[k];
        if(dict[tok])continue;
        // dict 항목의 부분(공백 분리 단어)이면 정상 ("스승의"⊂"스승의날")
        var isPart=false;
        for(var dd=0;dd<dictArr.length;dd++){if(dictArr[dd].indexOf(tok)>=0){isPart=true;break;}}
        if(isPart)continue;
        for(var dd=0;dd<dictArr.length;dd++){var ref=dictArr[dd];
          if(ref.length<3)continue;
          if(editDist1(tok,ref)){col.add("의심",page.num,"오타 의심: '"+tok+"' (기준: '"+ref+"')",rect);break;}
        }
      }}
    }
  }
}

// ---------- 5) 같은 패턴 글자크기 outlier ----------
function checkSizeOutlier(pages,col){
  // "음M.D" 표기들의 크기 분포
  var freq={},where={};
  for(var p=0;p<pages.length;p++){var pg=pages[p];
    for(var i=0;i<pg.tokens.length;i++){var t=pg.tokens[i];
      if(!/^음\d{1,2}\.\d{1,2}$/.test(t.t.replace(/\s+/g,"")))continue;
      var s=Math.round(t.size*2)/2;
      freq[s]=(freq[s]||0)+1;
      if(!where[s])where[s]=[];
      if(where[s].length<4)where[s].push("p"+pg.num);
    }
  }
  var total=0,keys=[];for(var k in freq){total+=freq[k];keys.push(k);}
  if(total<20)return;
  for(var i=0;i<keys.length;i++){var k=keys[i];
    if(freq[k]/total<0.03&&freq[k]<=5){
      col.add("의심","-","음력 표기 글자크기 이상: "+k+"pt가 "+freq[k]+"곳 ("+where[k].join(",")+") — 대부분은 다른 크기",null);
    }
  }
}

// ---------- 메인 ----------
function runCheck(pages,moogyul,year,progressCb){
  var ctx=makeCtx(moogyul,year);
  var col=new Collector();
  var dict=buildDict(ctx);var dictArr=[];for(var k in dict)dictArr.push(k);
  // 페이지 월 시퀀스 추적
  var curM=null,curY=null,monthSeq=[];
  var triplesTotal=0,gridsTotal=0;
  for(var p=0;p<pages.length;p++){
    var pg=pages[p];
    pg.tokens=mergeTokens(pg.tokens);
    var ml=detectMonthLabel(pg);
    if(ml){
      if(curM===null){curY=(ml.m===12)?year-1:year;}
      else if(ml.m===1&&curM===12)curY++;
      else if(ml.m<curM&&!(curM===12&&ml.m===1)&&ml.m!==curM){
        // 역행 (같은 달 반복은 정상: 월간+주간들)
        if(!(ml.m===curM))col.count("월역행의심");
      }
      curM=ml.m;
      if(monthSeq.length===0||monthSeq[monthSeq.length-1].m!==curM||monthSeq[monthSeq.length-1].y!==curY)
        monthSeq.push({y:curY,m:curM,page:pg.num});
    }
    var isYearPage=false;
    // 연간 페이지 추정: 그리드/미니가 6개 이상
    var runs=extractRuns(pg);var g=assembleGrids(runs);var big=0;
    for(var i=0;i<g.length;i++)if(g[i].total>=28)big++;
    if(big>=6)isYearPage=true;
    triplesTotal+=checkTriples(pg,ctx,curY||year,curM,col);
    gridsTotal+=checkGrids(pg,ctx,curY||year,curM,col,isYearPage);
    checkTexts(pg,ctx,col,dict,dictArr);
    if(progressCb)progressCb(p+1,pages.length);
  }
  checkSizeOutlier(pages,col);
  // 월 시퀀스 요약
  var seqStr=[];for(var i=0;i<monthSeq.length;i++)seqStr.push(monthSeq[i].y%100+"/"+monthSeq[i].m+"(p"+monthSeq[i].page+")");
  return {
    issues:col.issues,
    summary:{
      pages:pages.length,
      triples:triplesTotal,
      grids:gridsTotal,
      monthSeq:seqStr,
      errors:col.issues.filter(function(x){return x.sev==="오류";}).length,
      warns:col.issues.filter(function(x){return x.sev==="의심";}).length
    }
  };
}

var API={runCheck:runCheck,mergeTokens:mergeTokens,_internal:{extractRuns:extractRuns,assembleGrids:assembleGrids,gridMatchesMonth:gridMatchesMonth}};
if(typeof module!=="undefined"&&module.exports)module.exports=API;
else root.DiaryChecker=API;
})(typeof window!=="undefined"?window:globalThis);
