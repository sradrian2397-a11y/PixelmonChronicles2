package chronicles.shop;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import java.lang.reflect.Method;

/** Native 1.21.1 item argument and inventory; never reduce component identity to Material.
 * No NMS writes during capacity checks. Call ONLY on the main server thread.
 */
final class NativeStacks {
 private final Class<?> stackClass;
 private final Object itemArgument;
 private final Method parse,create,empty,count,max,same,copy;
 private final java.lang.reflect.Constructor<?> reader;
 final String checkedBallLimits;
 NativeStacks() throws Exception {
  Object server=call(Bukkit.getServer(),"getServer");
  Object commands=call(server,"getCommands");
  Object dispatcher=call(commands,"getDispatcher");
  Object root=call(dispatcher,"getRoot");
  Object give=child(root,"give");
  if(give==null)give=child(root,"minecraft:give");
  if(give==null)throw new IllegalStateException("Comando give nativo no disponible");
  Object targets=child(give,"targets"), item=child(targets,"item");
  itemArgument=call(item,"getType");
  ClassLoader nativeLoader=server.getClass().getClassLoader();
  Class<?> argClass=Class.forName("net.minecraft.commands.arguments.item.ItemArgument",true,nativeLoader);
  if(!argClass.isInstance(itemArgument))throw new IllegalStateException("Argumento give no nativo");
  Class<?> stringReader=Class.forName("com.mojang.brigadier.StringReader",true,nativeLoader);
  reader=stringReader.getConstructor(String.class);
  parse=argClass.getMethod("parse",stringReader);
  Class<?> inputClass=Class.forName("net.minecraft.commands.arguments.item.ItemInput",true,nativeLoader);
  create=inputClass.getMethod("createItemStack",int.class,boolean.class);
  stackClass=Class.forName("net.minecraft.world.item.ItemStack",true,nativeLoader);
  empty=stackClass.getMethod("isEmpty");count=stackClass.getMethod("getCount");
  max=stackClass.getMethod("getMaxStackSize");
  same=stackClass.getMethod("isSameItemSameComponents",stackClass,stackClass);
  copy=stackClass.getMethod("copyWithCount",int.class);
  // A real registry-driven sanity check: exact types must not merge.
  Object a=prototype("pixelmon:poke_ball[pixelmon:poke_ball=poke_ball]");
  Object b=prototype("pixelmon:poke_ball[pixelmon:poke_ball=friend_ball]");
  Object c=prototype("pixelmon:poke_ball[pixelmon:poke_ball=premier_ball]");
  if(!identical(a,a)||identical(a,b)||identical(b,c)||identical(a,c))throw new IllegalStateException("Componentes de Poké Ball no distinguibles");
  checkedBallLimits="normal="+stackMax(a)+", amigo="+stackMax(b)+", honor="+stackMax(c);
 }
 private static Object child(Object node,String name)throws Exception {
  if(node==null)throw new IllegalStateException("Nodo give no disponible");
  return node.getClass().getMethod("getChild",String.class).invoke(node,name);
 }
 private static Object call(Object o,String name)throws Exception{return o.getClass().getMethod(name).invoke(o);}
 Object prototype(String arg)throws Exception {
  Object r=reader.newInstance(arg), input=parse.invoke(itemArgument,r);
  if((boolean)call(r,"canRead"))throw new IllegalArgumentException("Argumento incompleto");
  Object s=create.invoke(input,1,true);
  if(isEmpty(s)||stackMax(s)<1)throw new IllegalArgumentException("Objeto vacío o inválido");
  return s;
 }
 private boolean isEmpty(Object s)throws Exception{return (boolean)empty.invoke(s);}
 private int units(Object s)throws Exception{return (int)count.invoke(s);}
 int stackMax(Object s)throws Exception{return (int)max.invoke(s);}
 private boolean identical(Object a,Object b)throws Exception{return (boolean)same.invoke(null,a,b);}
 private Object inventory(Player p)throws Exception{return call(call(p,"getHandle"),"getInventory");}
 private Object slot(Object inv,int i)throws Exception{return inv.getClass().getMethod("getItem",int.class).invoke(inv,i);}
 private int limit(Object inv,Object s)throws Exception{
  int n=Math.min(stackMax(s),(int)call(inv,"getMaxStackSize"));
  try{n=Math.min(n,(int)inv.getClass().getMethod("getMaxStackSize",stackClass).invoke(inv,s));}catch(NoSuchMethodException ignored){}
  return n;
 }
 static int slotRoom(boolean vacant,boolean matching,int quantity,int limit){
  if(limit<1)return 0;
  return vacant?limit:matching?Math.max(0,limit-quantity):0;
 }
 private int capacity(Object inv,Object proto)throws Exception{
  int cap=0,limit=limit(inv,proto);
  for(int i=0;i<36;i++){
   Object s=slot(inv,i);
   boolean vacant=isEmpty(s);
   cap+=slotRoom(vacant,!vacant&&identical(proto,s),vacant?0:units(s),vacant?limit:Math.min(limit,limit(inv,s)));
  }
  return cap;
 }
 int capacity(Player p,String arg)throws Exception{return capacity(inventory(p),prototype(arg));}
 // Count storage and offhand because native Inventory.add can merge into the latter.
 private int total(Object inv,Object proto)throws Exception{
  int n=0;
  for(int i=0;i<=40;i++){
   if(i>=36&&i<40)continue;
   Object s=slot(inv,i);
   if(!isEmpty(s)&&identical(s,proto))n+=units(s);
  }
  return n;
 }
 String deliver(Player p,String arg,int amount)throws Exception{
  Object inv=inventory(p),proto=prototype(arg);
  if(capacity(inv,proto)<amount)return "deferred";
  int before=total(inv,proto),maximum=limit(inv,proto);
  Method add=inv.getClass().getMethod("add",stackClass);
  // As in vanilla give, split input into legal stack sizes. Unlike give, never drop leftovers.
  for(int left=amount;left>0;){
   int n=Math.min(left,maximum);
   Object part=copy.invoke(proto,n);
   add.invoke(inv,part);
   if(!isEmpty(part))return "review";
   left-=n;
  }
  if(total(inv,proto)-before!=amount)return "review";
  call(inv,"setChanged");
  p.updateInventory();
  p.saveData();
  return "delivered";
 }
}
