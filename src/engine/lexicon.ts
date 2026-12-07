// 凡几 · 纸性引擎 · 物象词典
// 每行：key|名字/同义词|身体|外观|h,s,l|移动|体型|标签|吃什么|释放什么
// 标签决定反应。新加一种东西只需一行，反应全部由标签推导，不需要写剧本。
import type { Concept, Element, Look, Move } from './types'

const RAW = `
dog|小狗/狗/狗狗/汪汪/小狗狗/柴犬/柯基|quad|ear=floppy tail=curl|30,45,62|walk|2|animal mammal dog playful loyal fear_thunder warm_blood|bone meat|sound
puppy|小奶狗/幼犬|quad|ear=floppy tail=stub|35,40,70|walk|1|animal mammal dog playful baby fear_thunder|milk bone|-
cat|小猫/猫/猫咪/喵/喵喵/橘猫/猫猫|quad|ear=point tail=long|25,70,58|walk|2|animal mammal cat curious nap hunter dislike_water|fish milk|-
kitten|小奶猫/幼猫|quad|ear=point tail=long|30,25,80|walk|1|animal mammal cat baby curious nap dislike_water|milk fish|-
rabbit|兔子/小兔/兔兔/小白兔|quad|ear=long tail=puff|0,0,92|hop|1|animal mammal timid hop gentle|carrot grass clover|-
fox|狐狸/小狐狸/狐|quad|ear=point tail=bushy|22,80,52|walk|2|animal mammal clever hunter night|chicken fish|-
wolf|狼/大灰狼|quad|ear=point tail=bushy|220,8,55|walk|3|animal mammal wolf hunter night howl|meat|sound
bear|熊/小熊/熊熊/棕熊/白熊/北极熊|quad|ear=round tail=stub snout=long|25,40,38|walk|3|animal mammal big sleepy sweet_tooth hibernate|honey fish fruit|-
panda|熊猫/大熊猫|quad|ear=round tail=stub pattern=panda|0,0,94|walk|3|animal mammal lazy sleepy gentle|bamboo|-
tiger|老虎/小老虎/虎|quad|ear=round tail=long pattern=stripe|28,85,55|walk|3|animal mammal hunter brave big|meat|sound
lion|狮子/小狮子|quad|ear=round tail=tuft neck=mane|38,70,58|walk|3|animal mammal hunter brave big|meat|sound
deer|小鹿/鹿/梅花鹿|quad|ear=point tail=stub neck=antler pattern=spot|28,55,60|walk|2|animal mammal timid gentle|grass leaf|-
horse|马/小马/马儿|quad|ear=point tail=long neck=mane|20,35,45|walk|3|animal mammal fast|grass apple|-
sheep|羊/小羊/绵羊|quad|ear=floppy tail=puff pattern=wool|40,15,92|walk|2|animal mammal gentle wool|grass|-
cow|牛/奶牛/小牛|quad|ear=floppy tail=tuft pattern=spot|0,0,92|walk|3|animal mammal gentle|grass|-
pig|猪/小猪/猪猪|quad|ear=floppy tail=curl snout=pig|350,60,82|walk|2|animal mammal lazy mud_lover|apple fruit|-
elephant|大象/象|quad|ear=big tail=thin snout=trunk|210,10,62|walk|4|animal mammal big gentle water_spray|fruit grass|rain
giraffe|长颈鹿|quad|ear=point tail=tuft neck=long pattern=spot|40,75,62|walk|4|animal mammal tall gentle|leaf|-
mouse|老鼠/小老鼠/仓鼠|quad|ear=round tail=thin|30,10,70|walk|1|animal mammal mouse timid small|cheese nut seed|-
squirrel|松鼠/小松鼠|quad|ear=point tail=bushy|25,65,50|hop|1|animal mammal busy climber|nut|-
monkey|猴子/小猴/猴|quad|ear=round tail=curl|28,45,45|hop|2|animal mammal playful climber|banana fruit|sound
hedgehog|刺猬/小刺猬|quad|ear=round tail=stub pattern=spike|30,30,45|walk|1|animal mammal timid prickly|fruit|-
dino|恐龙/小恐龙/霸王龙|quad|ear=none tail=long snout=long pattern=spike|110,40,48|walk|4|animal reptile big brave|meat|sound
dragon|龙/小龙/飞龙|quad|ear=horn tail=long snout=long pattern=spike|0,70,52|fly|4|animal myth fly fire_breath brave|gem|heat spark
unicorn|独角兽|quad|ear=horn tail=long neck=mane|300,30,90|walk|3|animal myth magic gentle|rainbow candy|magic
qilin|麒麟|quad|ear=horn tail=bushy neck=mane|45,80,62|walk|3|animal myth magic lucky|-|magic
sparrow|麻雀/小鸟/鸟/鸟儿/小麻雀|bird|tail=short|28,40,55|fly|1|animal bird fly sing timid|seed rice|sound
magpie|喜鹊|bird|tail=long|220,15,30|fly|1|animal bird fly sing lucky shiny_lover|gem|sound
crow|乌鸦|bird|tail=fan|240,10,22|fly|1|animal bird fly clever shiny_lover night|gem bread|sound
swallow|燕子|bird|tail=fork|215,40,30|fly|1|animal bird fly spring fast|insect|sound
pigeon|鸽子/白鸽/信鸽|bird|tail=fan|210,8,80|fly|1|animal bird fly messenger gentle|rice bread|-
parrot|鹦鹉|bird|tail=long|120,65,48|fly|1|animal bird fly chatty|fruit seed|sound
owl|猫头鹰|bird|ear=tuft tail=short|30,35,40|fly|2|animal bird owl hunter fly night wise|mouse|sound
crane|纸鹤/千纸鹤/仙鹤/鹤|crane|-|0,0,96|fly|2|animal bird fly lucky wish gentle|fish|-
swan|天鹅/白天鹅|bird|neck=long tail=short|0,0,96|amphi|2|animal bird fly swim graceful|grass|-
duck|鸭子/小鸭/小黄鸭/鸭|bird|tail=short|50,85,62|amphi|1|animal bird swim playful waterbird|bread grass|sound
chicken|小鸡/鸡/公鸡/母鸡|bird|tail=fan|10,70,55|walk|1|animal bird morning_call|rice seed|sound
chick|鸡仔/小鸡仔/雏鸟|bird|tail=short|52,95,68|walk|1|animal bird baby|rice seed|-
penguin|企鹅/小企鹅|bird|tail=short pattern=tux|220,15,22|amphi|2|animal bird swim cold_lover|fish|-
peacock|孔雀|bird|tail=peacock|190,70,40|walk|2|animal bird proud pretty|seed|-
eagle|老鹰/鹰/雄鹰|bird|tail=fan|28,40,35|fly|3|animal bird fly hunter brave|fish mouse|sound
phoenix|凤凰/火凤凰|bird|tail=peacock|12,90,55|fly|3|animal bird fly myth fire_bird rebirth|-|heat light spark
hummingbird|蜂鸟|bird|tail=short|160,70,45|fly|1|animal bird fly fast nectar|nectar|-
fish|鱼/小鱼/鱼儿/小鱼儿|fish|-|200,60,60|swim|1|animal fish water_life edible|bread|bubble
goldfish|金鱼/小金鱼|fish|tail=fan|15,90,60|swim|1|animal fish water_life pretty|bread|bubble
koi|锦鲤|fish|tail=fan pattern=spot|8,80,58|swim|2|animal fish water_life lucky|bread|bubble
whale|鲸鱼/鲸/蓝鲸/小鲸鱼|whale|-|210,45,45|swim|5|animal fish water_life big gentle song water_spray|fish|bubble sound rain
dolphin|海豚|whale|-|200,30,62|swim|3|animal fish water_life playful smart|fish|bubble sound
shark|鲨鱼|fish|tail=fork|210,12,58|swim|3|animal fish water_life hunter|fish|-
octopus|章鱼|octopus|-|340,55,62|swim|2|animal water_life clever ink|crab fish|bubble
jellyfish|水母|jelly|-|280,50,80|swim|1|animal water_life glow drift|-|light
crab|螃蟹/小螃蟹/蟹|crab|-|8,75,55|amphi|1|animal water_life sideways pinch|fish|-
turtle|乌龟/小乌龟/海龟|turtle|-|110,35,45|amphi|2|animal reptile slow shelter_self wise|leaf grass|-
frog|青蛙/小青蛙/蛙|frog|-|100,60,50|amphi|1|animal amphibian hop rain_lover sing|insect|sound
tadpole|蝌蚪/小蝌蚪|fish|-|220,20,25|swim|1|animal amphibian baby water_life grow_frog|-|bubble
starfish|海星|star5|-|15,80,62|static|1|animal water_life sea wish|-|-
shell|贝壳/海螺|shell|-|20,40,85|static|1|object sea pretty echo|-|sound
bee|蜜蜂/小蜜蜂/蜂|bee|-|45,95,55|fly|1|animal insect fly pollinator busy|nectar|sound
butterfly|蝴蝶/花蝴蝶|butterfly|-|290,60,65|fly|1|animal insect fly pollinator pretty|nectar|-
firefly|萤火虫|bee|-|70,90,55|fly|1|animal insect fly glow night light_lover|nectar|light
dragonfly|蜻蜓|dragonfly|-|190,60,50|fly|1|animal insect fly rain_sense fast|insect|-
ladybug|瓢虫|bug|pattern=spot|0,80,52|crawl|1|animal insect lucky crawl|aphid|-
ant|蚂蚁/小蚂蚁|ant|-|0,40,25|crawl|1|animal insect busy team sweet_tooth|candy cake honey|-
snail|蜗牛/小蜗牛|snail|-|30,45,62|crawl|1|animal slow rain_lover shelter_self|leaf|-
worm|蚯蚓|worm|-|350,40,60|crawl|1|animal soil_maker rain_lover|-|-
cicada|蝉/知了|bug|-|90,30,35|fly|1|animal insect summer sing|-|sound
moth|飞蛾/蛾子|butterfly|-|40,20,75|fly|1|animal insect night light_lover|-|-
spider|蜘蛛/小蜘蛛|spider|-|0,0,25|crawl|1|animal web_maker patient|insect|-
seed|种子/一颗种子/籽|seed|-|35,45,40|static|1|plant seed grow|-|-
sprout|嫩芽/小芽/发芽|sprout|-|100,60,55|static|1|plant sprout grow|-|-
flower|花/小花/花朵/鲜花|flower|-|340,70,70|static|1|plant flower bloom nectar_src pretty grow|-|scent pollen
rose|玫瑰/红玫瑰/玫瑰花|flower|-|350,75,52|static|1|plant flower bloom nectar_src love prickly|-|scent heart
sunflower|向日葵/太阳花|sunflower|-|45,95,55|static|2|plant flower bloom follow_sun nectar_src|-|pollen
sakura|樱花/樱|flower|-|345,60,85|static|1|plant flower bloom spring petals|-|petal
tulip|郁金香|tulip|-|10,80,60|static|1|plant flower bloom|-|scent
daisy|雏菊/小雏菊|flower|-|50,30,95|static|1|plant flower bloom nectar_src|-|scent
dandelion|蒲公英|dandelion|-|50,10,95|static|1|plant flower wind_seed wish|-|-
lotus|荷花/莲花/睡莲|lotus|-|340,50,80|static|2|plant flower bloom water_plant|-|scent
tree|树/大树/小树/树木/树林|tree|-|120,40,40|static|4|plant tree tall shelter wood climbable|-|-
pine|松树/圣诞树/雪松|pine|-|140,40,32|static|4|plant tree tall wood evergreen|-|-
willow|柳树/垂柳|willow|-|90,45,50|static|4|plant tree tall wood wind_dancer|-|-
peachtree|桃树/桃花|tree|pattern=bloom|340,55,75|static|4|plant tree tall wood bloom nectar_src|-|petal scent
appletree|苹果树/果树|tree|pattern=fruit|110,45,40|static|4|plant tree tall wood fruit_bearer|-|-
bamboo|竹子/竹/竹林|bamboo|-|100,45,48|static|3|plant tall wood food_panda|-|-
grass|小草/草/草地/青草|grass|-|95,55,50|static|1|plant grass edible_grass grow|-|-
clover|四叶草/三叶草|clover|-|120,55,45|static|1|plant lucky edible_grass|-|-
cactus|仙人掌|cactus|-|110,40,45|static|2|plant prickly desert drought|-|-
mushroom|蘑菇/小蘑菇/蘑菇菌|mushroom|-|5,75,55|static|1|plant fungus rain_lover shelter_small|-|-
maple|枫叶/红叶|leaf|-|15,85,52|drift|1|plant leaf autumn wind_carry|-|-
leaf|叶子/树叶/落叶|leaf|-|90,50,45|drift|1|plant leaf wind_carry edible_leaf|-|-
reed|芦苇|grass|-|45,40,62|static|2|plant grass water_plant wind_dancer|-|-
rice_plant|稻子/麦子/稻穗|grass|-|45,75,58|static|2|plant grain food|-|-
cloud|云/白云/云朵/小云|cloud|-|210,20,94|float|3|weather cloud sky raincloud_able|-|-
raincloud|乌云/雨云/阴天|cloud|-|220,12,55|float|3|weather cloud sky raincloud dark|-|rain
storm|雷/打雷/雷雨/雷雨云|cloud|-|240,15,38|float|4|weather cloud sky raincloud thunder dark|-|rain spark sound
rain|雨/下雨/雨滴/雨水/小雨/大雨/雨天|cloud|-|210,25,72|float|2|weather cloud sky raincloud|-|rain
snow|雪/下雪/雪花|snowflake|-|200,40,95|drift|1|weather cold snow_src|-|snow
wind|风/一阵风/微风/大风|swirl|-|180,30,85|drift|2|weather wind_src air|-|wind
rainbow|彩虹|rainbow|-|0,0,100|static|4|weather rainbow pretty wish|-|magic
sun|太阳/阳光/晴天/日光|sun|-|42,95,60|float|4|celestial sun hot bright day|-|heat light
moon|月亮/月光/明月/月|moon|-|50,60,85|float|3|celestial moon night bright calm|-|light
star|星星/星/小星星/星光|star5|-|48,95,65|float|1|celestial star night bright wish|-|light magic
meteor|流星|meteor|-|45,90,70|fly|2|celestial star wish fast|-|light magic
fog|雾/薄雾|cloud|-|200,5,88|drift|3|weather fog damp|-|steam
ice|冰/冰块/冰山|ice|-|195,60,85|static|2|cold ice frozen_water melt slippery|-|cold
frost|霜/霜花|snowflake|-|190,40,92|static|1|cold frost melt|-|cold
fire|火/火焰/火苗/篝火/营火|flame|-|20,95,55|static|2|hot fire burning bright|-|heat light spark
firework|烟花/烟火/焰火|firework|-|330,90,60|static|2|fire celebrate loud bright|-|spark sound light
lightning|闪电|bolt|-|55,95,65|static|2|weather electric bright|-|spark
dew|露珠/露水|drop|-|190,60,80|static|1|water liquid morning|-|-
umbrella|雨伞/伞/小伞|umbrella|-|5,70,58|static|2|object shelter rain_guard openable|-|-
house|房子/小屋/家/房间/屋子|house|-|20,45,62|static|4|object shelter building warm_place light_at_night|-|-
boat|小船/船/纸船|boat|-|200,55,55|swim|2|object vehicle floats carrier|-|-
lantern|灯笼/灯/路灯/台灯/灯光|lantern|-|5,85,55|static|2|object light_at_night warm bright|-|light
candle|蜡烛/烛光|candle|-|45,70,85|static|1|object light_at_night hot fragile_flame wish|-|light heat
kite|风筝|kite|-|350,80,60|static|2|object wind_lift paper|-|-
plane|纸飞机/飞机|plane|-|210,30,90|static|1|object wind_lift paper messenger|-|-
balloon|气球/热气球|balloon|-|350,85,62|float|2|object float_up fragile_pop light_weight|-|-
windmill|风车/大风车|windmill|-|30,60,60|static|3|object wind_turn|-|wind
chime|风铃/铃铛/铃|bell|-|45,80,60|static|1|object ring_in_wind metal|-|sound
letter|信/信封/情书/纸条|envelope|-|30,40,90|static|1|object paper messenger love|-|heart
gift|礼物/礼盒/惊喜|gift|-|350,75,58|static|1|object surprise celebrate|-|heart
tea|茶/一杯茶/热茶|cup|-|90,40,50|static|1|object drink hot cozy|-|steam heat
coffee|咖啡/拿铁|cup|-|25,50,35|static|1|object drink hot wake|-|steam heat
bottle|漂流瓶/瓶子|bottle|-|160,40,70|swim|1|object floats messenger glass|-|-
clock|时钟/闹钟/钟|clock|-|35,60,55|static|1|object time loud morning_call|-|sound
scarf|围巾|scarf|-|0,70,55|static|1|object warm cozy wool|-|heat
pillow|枕头/被子/毯子|pillow|-|210,40,85|static|1|object cozy sleep_aid soft|-|-
book|书/书本/日记/本子|book|-|15,55,50|static|1|object knowledge sleep_aid paper|-|-
guitar|吉他/琴|guitar|-|25,60,50|static|2|object music|-|sound
musicbox|八音盒/音乐盒|gift|-|300,30,75|static|1|object music gentle|-|sound
piano|钢琴|piano|-|0,0,20|static|3|object music|-|sound
camera|相机/照相机|camera|-|0,0,30|static|1|object memory flash|-|light
ball|球/皮球/小球/足球|ball|-|10,80,58|walk|1|object round bouncy toy|-|-
car|小汽车/汽车/车|car|-|0,75,55|walk|2|object vehicle metal loud carrier|-|sound
bike|自行车/单车|bike|-|190,60,45|walk|2|object vehicle carrier|-|-
train|火车/小火车|train|-|0,65,45|walk|4|object vehicle loud carrier steam_engine|-|sound steam
rocket|火箭|rocket|-|0,0,92|static|3|object vehicle space hot loud|-|heat spark
planet|星球/地球/行星|planet|-|200,55,55|float|3|celestial space|-|-
gem|宝石/钻石/宝藏/珍珠|gem|-|190,80,65|static|1|object shiny treasure|-|light
stone|石头/石子/岩石/小石头|stone|-|30,8,60|static|1|object hard heavy|-|-
sand|沙子/沙滩/沙堡|stone|-|42,50,75|static|2|object beach|-|-
snowman|雪人|snowman|-|200,20,96|static|2|object cold snow melt|-|cold
scarecrow|稻草人|scarecrow|-|40,55,55|static|3|object guard scare_birds|-|-
chest|宝箱/箱子|chest|-|30,60,40|static|2|object treasure openable|-|-
kettle|水壶/茶壶|kettle|-|190,20,70|static|1|object hot steam_maker|-|steam
fridge|冰箱|fridge|-|200,15,90|static|3|object cold_maker|-|cold
stove|炉子/火炉/壁炉|stove|-|15,40,35|static|2|object hot warm_place|-|heat light
fan|风扇/扇子|fan|-|190,40,70|static|1|object wind_maker|-|wind
magnet|磁铁/吸铁石|magnet|-|0,80,52|static|1|object magnetic|-|-
mirror|镜子|mirror|-|200,30,85|static|1|object shiny reflect|-|light
apple|苹果/红苹果|apple|-|0,80,55|static|1|food fruit edible sweet|-|scent
strawberry|草莓|apple|pattern=seed|350,85,55|static|1|food fruit edible sweet|-|scent
banana|香蕉|banana|-|52,95,62|static|1|food fruit edible sweet|-|-
orange|橘子/橙子|apple|-|30,95,58|static|1|food fruit edible sweet|-|scent
grape|葡萄|grape|-|280,50,45|static|1|food fruit edible sweet|-|-
watermelon|西瓜|melon|-|120,55,40|static|2|food fruit edible summer|-|-
peach|桃子/桃|apple|-|15,70,78|static|1|food fruit edible sweet|-|scent
pitaya|火龙果|apple|pattern=seed|330,75,58|static|1|food fruit edible sweet|-|scent
mango|芒果/菠萝/凤梨|apple|-|42,95,58|static|1|food fruit edible sweet|-|scent
lemon|柠檬|apple|-|55,90,60|static|1|food fruit edible sour|-|scent
cherry|樱桃/车厘子|apple|-|350,85,45|static|1|food fruit edible sweet|-|scent
pear|梨/梨子|apple|-|60,60,70|static|1|food fruit edible sweet|-|-
carrot|胡萝卜/萝卜|carrot|-|25,90,55|static|1|food vegetable edible|-|-
candy|糖/糖果/棒棒糖/软糖|candy|-|330,80,70|static|1|food sweet edible sugar melt_wet|-|scent
cake|蛋糕/生日蛋糕|cake|-|340,50,85|static|2|food sweet edible celebrate soggy_wet|-|scent
chocolate|巧克力|candy|-|20,50,28|static|1|food sweet edible melt_heat|-|scent
icecream|冰淇淋/雪糕/冰激凌|icecream|-|330,60,85|static|1|food sweet edible cold melt_heat|-|cold scent
bread|面包/吐司|bread|-|35,70,65|static|1|food edible soggy_wet|-|scent
cookie|饼干/曲奇|cookie|-|32,60,60|static|1|food sweet edible crumbly|-|scent
honey|蜂蜜/蜜|honey|-|40,95,55|static|1|food sweet edible sticky|-|scent
milk|牛奶/奶|cup|-|0,0,97|static|1|food drink edible|-|-
fishfood|小鱼干/鱼干|fish|-|35,40,55|static|1|food edible meat_like|-|scent
bone|骨头|bone|-|40,30,92|static|1|food edible dog_toy|-|-
meat|肉/鸡腿/排骨|bone|-|10,60,50|static|1|food edible meat_like|-|scent
cheese|奶酪/芝士|cheese|-|48,90,62|static|1|food edible|-|scent
dumpling|饺子/汤圆|dumpling|-|40,20,94|static|1|food edible warm festival|-|steam
mooncake|月饼|cookie|-|35,65,50|static|1|food edible festival moon_link|-|-
rice|米饭/大米/米|bowl|-|0,0,96|static|1|food edible grain|-|steam
bun|包子/馒头|dumpling|-|40,30,92|static|1|food edible warm|-|steam
milktea|奶茶/珍珠奶茶|cup|-|30,40,70|static|1|food drink sweet|-|scent
egg|鸡蛋/蛋/彩蛋|egg|-|35,40,90|static|1|food egg hatchable|-|-
nut|坚果/松果/栗子/核桃|nut|-|28,55,40|static|1|food edible nut_food|-|-
heart|爱心/心/爱/喜欢/想念/想你|heart|-|350,75,62|float|1|abstract love warm|-|heart
hug|拥抱/抱抱|heart|-|10,70,70|float|1|abstract love warm|-|heart heat
dream|梦/梦想/美梦|cloud|-|270,40,85|float|2|abstract dream night magic|-|magic
goodnight|晚安|moon|-|230,40,75|float|2|abstract night sleep_aid|-|light
morning|早安/早上好/清晨|sun|-|35,90,65|float|2|abstract morning day|-|light heat
birthday|生日/生日快乐|cake|-|340,60,80|static|2|abstract celebrate|-|heart
tear|眼泪/泪/哭|drop|-|210,50,70|static|1|abstract sad water liquid|-|-
cheer|加油/努力/勇敢|flame|-|25,95,58|static|1|abstract brave hot|-|heat spark
angry|生气/愤怒/气死|cloud|-|0,40,40|float|2|abstract angry raincloud thunder dark|-|spark
tired|累/困/好困/疲惫|pillow|-|240,20,80|static|1|abstract sleep_aid tired|-|-
cold_feel|冷/好冷/冬天|snowflake|-|200,40,92|drift|1|abstract cold|-|cold
time|时间/时光/岁月|clock|-|35,40,60|static|1|abstract time|-|-
future|未来/明天/以后|star5|-|260,60,70|float|1|abstract wish|-|magic
memory|回忆/记忆/从前|book|-|20,30,70|static|1|abstract knowledge|-|-
song|歌/唱歌/音乐/歌声|note|-|280,60,55|float|1|abstract music|-|sound
sea|大海/海/海浪/海边|wave|-|200,70,50|static|3|water liquid sea|-|bubble
mountain|山/大山/高山/山峰|mountain|-|150,20,50|static|5|terrain tall|-|-
road|路/小路/远方|road|-|35,25,65|static|2|terrain|-|-
grad|毕业/学士帽|cap|-|0,0,20|static|1|abstract celebrate|-|heart
exam|考试/作业/学习|book|-|210,40,55|static|1|abstract knowledge stress|-|gloom
person|小人/人/宝宝/孩子/朋友/小孩/纸人|person|-|25,60,80|walk|2|animal human friend|cake candy bread rice|-
puddle|水洼/小水坑/水坑|puddle|-|205,50,65|static|1|water liquid puddle|-|-
ash|灰烬/灰|stone|-|0,0,45|static|1|ash fertile|-|-
mud|泥/泥巴/泥坑|puddle|-|28,40,35|static|1|mud soil|-|-
steam|水汽/蒸汽/热气|cloud|-|200,10,96|float|1|steam rising|-|-
snowpile|雪堆/雪球|snowball|-|200,30,96|static|1|cold snow melt rollable|-|cold
fruit|果子/果实/水果|apple|-|20,85,55|static|1|food fruit edible sweet|-|scent
nectar|花蜜|honey|-|50,90,70|static|1|food nectar sweet|-|scent
skylantern|孔明灯/天灯|lantern|-|24,88,62|float|1.5|skylantern lantern paper warm light_at_night fly_up|-|light heat
riverlantern|河灯/莲花灯|lotus|-|34,90,68|static|1.1|riverlantern lantern floats water_plant warm light_at_night|-|light
tanghulu|冰糖葫芦/糖葫芦|apple|-|352,82,52|static|1|tanghulu food sweet fruit edible cold|-|scent
aurora|极光/纸雕极光|aurora|-|165,78,64|float|3.2|aurora magic light night glow pretty wish|-|magic light
whirlpetal|花旋风/花雨旋风|swirl|-|340,68,78|drift|1.6|whirlpetal wind wind_carry|-|petal wind
shishi|惊鹿/竹筒惊鹿|bamboo|-|95,38,48|static|1.3|wood bamboo music sound_maker|-|sound
eel|电鳗|fish|-|210,80,52|swim|1.4|animal fish water_life electric metal|-|spark
koi|锦鲤/好运锦鲤|fish|-|18,92,58|swim|1.3|animal fish water_life lucky shiny|-|magic
box|纸箱/快递箱|chest|-|34,36,64|static|1.4|paper box shelter_small cat_trap|-|-
keyboard|键盘|piano|-|220,16,38|static|1.3|metal tech work cat_trap|-|sound
phone|手机|mirror|-|220,20,30|static|0.9|metal glass tech bright|-|light
quilt|被子/棉被|pillow|-|20,36,86|static|1.8|cloth soft warm sleep_aid shelter_small|-|heat
sofa|沙发|pillow|-|30,28,62|static|2.2|cloth soft sleep_aid lazy|-|heart
hotpot|火锅|bowl|-|8,84,52|static|1.6|food warm hot spicy feast|-|steam scent heat
bbq|烧烤/烤串|flame|-|22,82,52|static|1.3|food warm hot feast|-|scent heat
saltedfish|咸鱼/摸鱼|fish|-|205,22,68|static|1.1|fish lazy funny mood_chill|-|-
coin|金币/元宝/暴富|gem|-|46,94,58|static|1|metal shiny lucky treasure|-|light
lighthouse|灯塔|house|-|8,76,58|static|3.2|house tall light_at_night bright shelter|-|light
plum|红梅/梅花|tree|-|348,72,62|static|2.6|tree plant flower cold_lover|-|petal scent
biyicrane|比翼鹤/比翼纸鹤|crane|gold=true|12,84,64|fly|1.4|duet_keepsake keepsake protected warm lucky shiny|-|heart magic
bingdilotus|并蒂莲灯/并蒂莲|lotus|gold=true|340,78,70|static|1.3|duet_keepsake keepsake protected floats water_plant warm light_at_night|-|light scent
starbottle|同心星瓶/双星许愿瓶|gem|gold=true|205,78,66|static|1.2|duet_keepsake keepsake protected glass shiny light_at_night|-|magic light
tongxinknot|同心纸胜/同心结|heart|gold=true|4,82,58|float|1.25|duet_keepsake keepsake protected warm lucky|-|heart
`

const parseLook = (s: string, hsl: string): Look => {
  const [h, sa, l] = hsl.split(',').map(Number)
  const look: Look = { h, s: sa, l }
  if (s !== '-') for (const kv of s.split(' ')) { const [k, v] = kv.split('='); (look as any)[k] = v }
  return look
}

export const LEX: Record<string, Concept> = {}
export const WORDS: [string, string][] = [] // [词, key] 按长度降序

for (const line of RAW.trim().split('\n')) {
  const [key, names, body, look, hsl, move, size, tags, eats, emits] = line.split('|')
  const nm = names.split('/')
  LEX[key] = {
    key, name: nm[0], body, look: parseLook(look, hsl), move: move as Move, size: Number(size),
    tags: tags.split(' '), eats: eats === '-' ? [] : eats.split(' '),
    emits: emits === '-' ? [] : (emits.split(' ') as Element[]),
  }
  for (const w of nm) WORDS.push([w, key])
}
WORDS.sort((a, b) => b[0].length - a[0].length)

/** 某个概念是否“像”某个 key 或标签（吃、配方都用它） */
export const isA = (c: Concept, what: string) => c.key === what || c.tags.includes(what)
