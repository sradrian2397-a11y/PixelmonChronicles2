package chronicles.shop;
import com.google.gson.*;
import org.bukkit.*;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import java.net.URI;
import java.net.ProxySelector;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.channels.FileChannel;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class ChroniclesShopDelivery extends JavaPlugin {
 private final Gson gson=new Gson();
 private ScheduledExecutorService executor;
 private HttpClient http;
 private URI url;
 private byte[] key;
 private Path journal;
 private volatile boolean active;
 private static final int MAX_BATCHES_PER_CYCLE=6;
 private NativeStacks stacks;
 private long after=0;
 private long lastStackWarning=0;
 @Override public void onEnable(){
  saveDefaultConfig();
  try{
   String s=getConfig().getString("key","");
   if(!s.matches("[0-9a-f]{64}"))throw new IllegalArgumentException("Configura la clave.");
   key=HexFormat.of().parseHex(s);
   url=URI.create(getConfig().getString("url",""));
   if(url.getUserInfo()!=null||url.getQuery()!=null||url.getFragment()!=null||!"/internal/shop-delivery".equals(url.getPath()))throw new IllegalArgumentException("URL inválida.");
   String host=url.getHost();
   if(!"https".equals(url.getScheme())&&!("http".equals(url.getScheme())&&getConfig().getBoolean("allow-private-http")&&host!=null&&host.matches("(192\\.168|10\\.[0-9]{1,3}|172\\.(1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}")))throw new IllegalArgumentException("HTTPS requerido (HTTP privado solo en pruebas).");
   if(!Bukkit.getOnlineMode())throw new IllegalArgumentException("Se requiere online-mode=true.");
   journal=getDataFolder().toPath().resolve("receipts"); Files.createDirectories(journal);
   http=HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).proxy(ProxySelector.of(null)).connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER).build();
   active=true;executor=Executors.newSingleThreadScheduledExecutor(r->{Thread t=new Thread(r,"ChroniclesShopDelivery");t.setDaemon(true);return t;});
   executor.scheduleWithFixedDelay(this::tick,1,3,TimeUnit.SECONDS);
   getLogger().info("Entrega web activada. Transporte HTTP/1.1 directo. Capacidad nativa por objeto; hasta 6 lotes por ciclo.");
  }catch(Exception e){getLogger().warning("Entrega web no activada: "+e.getMessage());getServer().getPluginManager().disablePlugin(this);}
 }
 @Override public void onDisable(){active=false;if(executor!=null)executor.shutdownNow();}
 private String sign(String s)throws Exception{Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(key,"HmacSHA256"));return HexFormat.of().formatHex(mac.doFinal(s.getBytes(StandardCharsets.UTF_8)));}
 private JsonObject request(JsonObject data)throws Exception{
  String body=gson.toJson(data),nonce=UUID.randomUUID().toString(),time=Long.toString(Instant.now().getEpochSecond());
  HttpRequest req=HttpRequest.newBuilder(url).version(HttpClient.Version.HTTP_1_1).timeout(Duration.ofSeconds(8)).header("Content-Type","application/json").header("X-Chronicles-Time",time).header("X-Chronicles-Nonce",nonce).header("X-Chronicles-Signature",sign("request\n"+time+"\n"+nonce+"\n"+body)).POST(HttpRequest.BodyPublishers.ofString(body)).build();
  HttpResponse<String> res=http.send(req,HttpResponse.BodyHandlers.ofString());
  String expected=sign("response\n"+nonce+"\n"+res.body());
  if(!java.security.MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),res.headers().firstValue("X-Chronicles-Signature").orElse("").getBytes(StandardCharsets.US_ASCII))||res.statusCode()!=200)throw new IllegalStateException("Respuesta no confirmada: HTTP "+res.statusCode());
  return JsonParser.parseString(res.body()).getAsJsonObject();
 }
 private JsonObject players(){
  JsonObject data=new JsonObject();data.addProperty("action","stack-offers");data.addProperty("after",after);JsonArray list=new JsonArray();
  for(Player p:Bukkit.getOnlinePlayers()){JsonObject x=new JsonObject();x.addProperty("uuid",p.getUniqueId().toString());list.add(x);}
  data.add("players",list);return data;
 }
 private boolean validArgument(String arg){
  return arg.length()<=512&&arg.matches("[a-z0-9_.-]+:[a-z0-9_./-]+(\\[pixelmon:poke_ball=[a-z0-9_]+\\]|\\[minecraft:custom_data=\\{Gen9Offset:1,tm:[0-9]+\\}\\])?");
 }
 private NativeStacks nativeStacks()throws Exception{
  if(stacks==null){
   stacks=new NativeStacks();
   getLogger().info("Capacidad nativa comprobada: variantes distintas; stacks "+stacks.checkedBallLimits+".");
  }
  return stacks;
 }
 private void stackWarning(Exception e){
  long now=System.currentTimeMillis();
  if(now-lastStackWarning>60000){lastStackWarning=now;getLogger().warning("Capacidad nativa no disponible; no se entregará sin comprobar espacio: "+diagnostic(e));}
 }
 private JsonObject selectOffer(JsonArray offers){
  for(JsonElement element:offers){
   JsonObject offer=element.getAsJsonObject();
   Player p=Bukkit.getPlayer(UUID.fromString(offer.get("uuid").getAsString()));
   String arg=offer.get("argument").getAsString();
   if(!active||p==null||!p.isOnline()||!validArgument(arg))continue;
   try{
    int n=Math.min(Math.min(990,offer.get("remaining").getAsInt()),nativeStacks().capacity(p,arg));
    if(n<1)continue;
    JsonObject claim=new JsonObject();claim.addProperty("action","stack-claim");
    claim.addProperty("line",offer.get("line").getAsLong());claim.addProperty("uuid",p.getUniqueId().toString());
    claim.addProperty("argument",arg);claim.addProperty("capacity",n);
    return claim;
   }catch(Exception e){stackWarning(e);}
  }
  return null;
 }
 private String grant(JsonObject job){
  UUID id=UUID.fromString(job.get("uuid").getAsString());Player p=Bukkit.getPlayer(id);
  int amount=job.get("amount").getAsInt();String arg=job.get("argument").getAsString();
  if(amount<1||amount>990||!validArgument(arg))return "review";
  if(!active||p==null||!p.isOnline())return "deferred";
  try{return nativeStacks().deliver(p,arg,amount);}
  catch(Exception e){stackWarning(e);return "review";}
 }
 private void persist(String attempt,String result)throws Exception{
  Path target=journal.resolve(attempt+".json"),tmp=journal.resolve(attempt+".tmp");
  JsonObject r=new JsonObject();r.addProperty("action","receipt");r.addProperty("attempt",attempt);r.addProperty("result",result);
  Files.writeString(tmp,gson.toJson(r),StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE);
  try(FileChannel c=FileChannel.open(tmp,StandardOpenOption.WRITE)){c.force(true);}
  Files.move(tmp,target,StandardCopyOption.ATOMIC_MOVE);
 }
 private void notifyOrder(JsonObject notification){
  if(notification==null)return;
  String id=notification.get("order").getAsString();
  UUID player=UUID.fromString(notification.get("uuid").getAsString());
  int units=notification.get("units").getAsInt();
  if(units<1||units>2000||!id.matches("[0-9a-f-]{36}"))return;
  Bukkit.getScheduler().runTask(this,()->{
   Player p=Bukkit.getPlayer(player);
   if(active&&p!=null&&p.isOnline())p.sendMessage(ChatColor.LIGHT_PURPLE+"[Chronicles] "+ChatColor.WHITE+"Entrega del pedido "+ChatColor.LIGHT_PURPLE+id.substring(0,8)+ChatColor.WHITE+" completada: "+ChatColor.GREEN+units+ChatColor.WHITE+(units==1?" objeto.":" objetos.")+" ¡Gracias por tu compra!");
  });
 }
 private void flush()throws Exception{
  try(var stream=Files.list(journal)){for(Path p:stream.filter(f->f.getFileName().toString().endsWith(".json")).toList()){
   JsonObject r=JsonParser.parseString(Files.readString(p)).getAsJsonObject();
   JsonObject response=request(r);
   if(!response.has("ok")||!response.get("ok").getAsBoolean())throw new IllegalStateException("Recibo no confirmado");
   Files.delete(p);
   if(response.has("notification")&&response.get("notification").isJsonObject())notifyOrder(response.getAsJsonObject("notification"));
  }}
 }
 // No registrar cuerpos HTTP, firmas ni cabeceras; limitar el detalle de excepciones.
 private String diagnostic(Throwable error){
  StringJoiner out=new StringJoiner(" <- ");
  for(int depth=0;error!=null&&depth<4;depth++,error=error.getCause()){
   String msg=error.getMessage();
   if(msg==null)msg="";
   msg=msg.replaceAll("(?i)[a-f0-9]{64}", "[redactado]").replaceAll("[\\p{Cntrl}]", " ");
   if(msg.length()>300)msg=msg.substring(0,300)+"...";
   out.add(error.getClass().getSimpleName()+(msg.isBlank()?"":": "+msg));
  }
  return out.toString();
 }
 private long lastWarning=0;
 private boolean connected=false;
 private void tick(){
  if(!active)return;
  try{
   flush();
   for(int batch=0;active&&batch<MAX_BATCHES_PER_CYCLE;batch++){
   JsonObject state=Bukkit.getScheduler().callSyncMethod(this,this::players).get(5,TimeUnit.SECONDS);
   JsonArray offers=request(state).getAsJsonArray("offers");
   if(!connected){connected=true;getLogger().info("Conexion firmada con la web confirmada.");}
   if(offers==null||offers.isEmpty()){after=0;return;}
   JsonObject selected=Bukkit.getScheduler().callSyncMethod(this,()->selectOffer(offers)).get(5,TimeUnit.SECONDS);
   if(selected==null){after=offers.size()==64?offers.get(offers.size()-1).getAsJsonObject().get("line").getAsLong():0;return;}
   JsonElement j=request(selected).get("job");
   if(j==null||j.isJsonNull()){after=0;return;}
   JsonObject job=j.getAsJsonObject();String attempt=UUID.fromString(job.get("attempt").getAsString()).toString();
   // Nunca repetir un intento cuyo resultado es incierto. El backend lo mostrará para revisión.
   if(!active)return;
   String result=Bukkit.getScheduler().callSyncMethod(this,()->grant(job)).get(10,TimeUnit.SECONDS);
   persist(attempt,result);flush();
   if(!"delivered".equals(result))break;
   }
  }catch(Exception e){long now=System.currentTimeMillis();if(active&&now-lastWarning>60000){lastWarning=now;getLogger().warning("Entrega pendiente o sin confirmar: "+diagnostic(e));}connected=false;}
 }
}
