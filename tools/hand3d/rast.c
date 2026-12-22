// UV 펼친 면을 채워 각 화소가 어느 삼각형의 어디인지 적는다. in: n tris, float uv[6] ; out: int32 tri, float32 b1,b2
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
int main(int c,char**v){int S=atoi(v[3]);FILE*f=fopen(v[1],"rb");int n;fread(&n,4,1,f);float*u=malloc(n*24);fread(u,24,n,f);fclose(f);
int*T=malloc(S*S*4);float*B=calloc(S*S*2,4);for(int i=0;i<S*S;i++)T[i]=-1;
for(int pass=0;pass<2;pass++)for(int t=0;t<n;t++){float*p=u+6*t;float ax=p[0]*S-.5f,ay=p[1]*S-.5f,bx=p[2]*S-.5f,by=p[3]*S-.5f,cx=p[4]*S-.5f,cy=p[5]*S-.5f;float d=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(fabsf(d)<1e-9)continue;
float e=pass?1.6f:0.f; int x0=floorf(fminf(ax,fminf(bx,cx))-e),x1=ceilf(fmaxf(ax,fmaxf(bx,cx))+e),y0=floorf(fminf(ay,fminf(by,cy))-e),y1=ceilf(fmaxf(ay,fmaxf(by,cy))+e);
if(x0<0)x0=0;if(y0<0)y0=0;if(x1>S-1)x1=S-1;if(y1>S-1)y1=S-1; float tol=pass?1.4f/sqrtf(fabsf(d)):1e-4f;
for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){int k=y*S+x;if(pass&&T[k]>=0)continue;float b1=((x-ax)*(cy-ay)-(cx-ax)*(y-ay))/d,b2=((bx-ax)*(y-ay)-(x-ax)*(by-ay))/d;if(b1>=-tol&&b2>=-tol&&b1+b2<=1+tol){T[k]=t;B[2*k]=b1;B[2*k+1]=b2;}}}
f=fopen(v[2],"wb");fwrite(T,4,S*S,f);fwrite(B,8,S*S,f);fclose(f);return 0;}
