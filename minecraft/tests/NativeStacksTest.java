package chronicles.shop;
public final class NativeStacksTest {
 static void expect(int n,int actual){if(n!=actual)throw new AssertionError(n+" != "+actual);}
 public static void main(String[] args){
  expect(64,NativeStacks.slotRoom(true,false,0,64));
  expect(3,NativeStacks.slotRoom(false,true,61,64));
  expect(0,NativeStacks.slotRoom(false,false,1,64)); // different components
  expect(0,NativeStacks.slotRoom(false,true,64,64));
  expect(0,NativeStacks.slotRoom(false,true,65,64));
  expect(16,NativeStacks.slotRoom(true,false,0,16));
  expect(1,NativeStacks.slotRoom(false,true,15,16));
  expect(1,NativeStacks.slotRoom(true,false,0,1));
  expect(0,NativeStacks.slotRoom(false,true,1,1));
  expect(0,NativeStacks.slotRoom(true,false,0,0));
  expect(99,NativeStacks.slotRoom(true,false,0,99));
  expect(2,NativeStacks.slotRoom(false,true,97,99));
  expect(8,NativeStacks.slotRoom(true,false,0,8));
  System.out.println("13 casos de capacidad correctos");
 }
}
