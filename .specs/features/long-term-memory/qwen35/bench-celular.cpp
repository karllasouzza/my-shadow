#include <cstdlib>
// Mede leitura, geração e memória do motor do app (librnllama) no celular. Vale também para modelos híbridos.
#include "llama.h"
#include "ggml-cpu.h"
#include "ggml-backend.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <algorithm>
#include <chrono>
#include <fstream>
#include <sys/stat.h>
#include <unistd.h>
#include <fcntl.h>
using namespace std;
static double now(){return chrono::duration<double,milli>(chrono::steady_clock::now().time_since_epoch()).count();}
static long proc(const char*p,const char*k){ifstream f(p);string l;while(getline(f,l))if(l.rfind(k,0)==0)return atol(l.c_str()+strlen(k))/1024;return 0;}
static long rss(){return proc("/proc/self/status","VmRSS:");}
static bool dec(llama_context*c,vector<llama_token>&t,int from,int to,int nb){for(int i=from;i<to;i+=nb){int n=min(nb,to-i);if(llama_decode(c,llama_batch_get_one(t.data()+i,n)))return false;}return true;}
int main(int a,char**v){
  // modelo modo threads n_prompt n_batch n_ubatch repack(0/1) kv(q8_0|f16|q4_0) fa(0/1) n_ctx
  string model=v[1],mode=v[2];int th=atoi(v[3]),np=atoi(v[4]),nb=atoi(v[5]),nub=atoi(v[6]);bool rep=atoi(v[7]);string kv=v[8];int fa=atoi(v[9]);int nctx=atoi(v[10]);
  llama_log_set([](ggml_log_level l,const char*t,void*){if(l>=GGML_LOG_LEVEL_ERROR&&l!=GGML_LOG_LEVEL_CONT)fputs(t,stderr);},nullptr);
  llama_backend_init();
  auto mp=llama_model_default_params();mp.n_gpu_layers=0;mp.use_extra_bufts=rep;if(getenv("NOMMAP"))mp.load_mode=LLAMA_LOAD_MODE_NONE;
  double t0=now();auto*m=llama_model_load_from_file(model.c_str(),mp);if(!m){puts("load fail");return 1;}double tl=now()-t0;
  auto cp=llama_context_default_params();cp.n_ctx=nctx;cp.n_batch=nb;cp.n_ubatch=nub;cp.n_threads=cp.n_threads_batch=th;
  cp.type_k=cp.type_v=kv=="q8_0"?GGML_TYPE_Q8_0:kv=="q4_0"?GGML_TYPE_Q4_0:GGML_TYPE_F16;
  cp.flash_attn_type=fa?LLAMA_FLASH_ATTN_TYPE_ENABLED:LLAMA_FLASH_ATTN_TYPE_DISABLED;
  auto*c=llama_init_from_model(m,cp);if(!c){puts("ctx fail");return 1;}
  // mesmos núcleos que o llama.rn escolhe: os de maior frequência primeiro
  auto tp=ggml_threadpool_params_default(th);vector<pair<int,int>>cores;
  for(int i=0;i<8;i++){ifstream f("/sys/devices/system/cpu/cpu"+to_string(i)+"/cpufreq/cpuinfo_max_freq");int q;if(f>>q)cores.push_back({q,i});}
  sort(cores.rbegin(),cores.rend());memset(tp.cpumask,0,sizeof tp.cpumask);for(int i=0;i<th&&i<(int)cores.size();i++)tp.cpumask[cores[i].second]=true;tp.strict_cpu=true;
  auto*pool=ggml_threadpool_new(&tp);llama_attach_threadpool(c,pool,pool);
  const llama_vocab*vo=llama_model_get_vocab(m);int nv=llama_vocab_n_tokens(vo);
  string base="A caderneta registra reflexões do dia, tarefas pendentes e ideias para conversar depois com calma. ";string txt;while(txt.size()<(size_t)np*6)txt+=base+to_string(txt.size())+" ";
  vector<llama_token>t(txt.size());int n=llama_tokenize(vo,txt.c_str(),txt.size(),t.data(),t.size(),true,true);t.resize(n);if(n<np+64){printf("poucos tokens %d\n",n);return 1;}t.resize(np+64);
  auto*mem=llama_get_memory(c);
  {vector<llama_token>w(t.begin(),t.begin()+16);dec(c,w,0,16,nb);llama_memory_clear(mem,true);}
  auto argmax=[&]{float*l=llama_get_logits_ith(c,-1);return (llama_token)(max_element(l,l+nv)-l);};
  t0=now();if(!dec(c,t,0,np,nb)){puts("decode fail");return 1;}double tp_ms=now()-t0;
  if(mode=="speed"){int g=64;t0=now();for(int i=0;i<g;i++){llama_token k=argmax();llama_decode(c,llama_batch_get_one(&k,1));}double tg=now()-t0;
    printf("%s th=%d np=%d ub=%d rep=%d kv=%s fa=%d load_ms=%.0f prefill_ms=%.0f prefill_tps=%.1f gen_tps=%.1f rss=%ldMB pico=%ldMB pss=%ldMB anon=%ldMB arquivo=%ldMB livre=%ldMB\n",mode.c_str(),th,np,nub,rep,kv.c_str(),fa,tl,tp_ms,np/tp_ms*1000,g/tg*1000,rss(),proc("/proc/self/status","VmHWM:"),proc("/proc/self/smaps_rollup","Pss:"),proc("/proc/self/status","RssAnon:"),proc("/proc/self/status","RssFile:"),proc("/proc/meminfo","MemAvailable:"));}
  return 0;}
