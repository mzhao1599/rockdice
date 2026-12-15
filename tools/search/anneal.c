#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <time.h>
#include <string.h>
static unsigned long long st=88172645463325252ULL;
static inline unsigned long long rnd(){st^=st<<13;st^=st>>7;st^=st<<17;return st;}
static double rf(){return (rnd()>>11)*(1.0/9007199254740992.0);}
int n,V=18,T,REV,M=1;
int d[8][6];
int w1(int*a,int*b){int c=0;for(int i=0;i<6;i++)for(int j=0;j<6;j++)c+=a[i]>b[j];return c;}
int w2(int*a,int*b){int c=0;int sa[36],sb[36];for(int i=0;i<6;i++)for(int j=0;j<6;j++){sa[i*6+j]=a[i]+a[j];sb[i*6+j]=b[i]+b[j];}
 for(int i=0;i<36;i++)for(int j=0;j<36;j++)c+=sa[i]>sb[j];return c;}
double edgecost(int i){int j=(i+1)%n;double c=0;int w=w1(d[i],d[j]);if(w<T)c+=10.0*(T-w);
 if(REV){int f=w2(d[i],d[j]),r=w2(d[j],d[i]);int def=M+f-r;if(def>0)c+=def/40.0;}return c;}
double cost(){double c=0;for(int i=0;i<n;i++)c+=edgecost(i);return c;}
double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
int main(int argc,char**argv){n=atoi(argv[1]);T=atoi(argv[2]);REV=atoi(argv[3]);double lim=atof(argv[4]);st^=atoi(argv[5])*2654435761ULL;if(argc>6)M=atoi(argv[6]);
 double t0=now();long it=0;
 while(now()-t0<lim){
  for(int i=0;i<n;i++)for(int k=0;k<6;k++)d[i][k]=rnd()%(V+1);
  double c=cost(),Tm=3.0;
  for(int s=0;s<200000;s++){Tm=3.0*(1-s/200000.0)+0.05;it++;
   int i=rnd()%n,k=rnd()%6,old=d[i][k];int nv=old+((rnd()&1)?1:-1)*(1+rnd()%3);if(nv<0||nv>V)continue;
   d[i][k]=nv;double c2=cost();
   if(c2<=c||rf()<exp((c-c2)/Tm)){c=c2;if(c<1e-9)break;}else d[i][k]=old;}
  if(c<1e-9){printf("FOUND %.4f\n",now()-t0);for(int i=0;i<n;i++){for(int k=0;k<6;k++)printf("%d ",d[i][k]);printf("\n");}return 0;}
 }
 printf("FAIL\n");return 1;}
