// 凡几 · 纸性引擎 · 物象词典
// 每行：key|名字/同义词|身体|外观|h,s,l|移动|体型|标签|吃什么|释放什么
// 标签决定反应。新加一种东西只需一行，反应全部由标签推导，不需要写剧本。
import type { Concept, Element, Look, Move } from './types'
import { EXTRA_RAW, EXTRA_SYNONYMS_A } from './lexiconExtra'
import { EXTRA_SYNONYMS_B } from './lexiconExtra2'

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
capybara|卡皮巴拉/水豚/佛系水豚/豚豚|quad|ear=round tail=stub|32,38,54|amphi|2|animal mammal calm lazy cute warm_blood|apple grass|heart
otter|海獭/水獭/小海獭/抱手海獭|quad|ear=round tail=long|28,34,48|amphi|1.5|animal mammal swim cute playful|fish shell|bubble
redpanda|小熊猫/红熊猫/干脆面|quad|ear=point tail=bushy pattern=stripe|16,74,50|walk|1.6|animal mammal cute playful warm_blood|bamboo apple|heart
shiba|柴犬/阿柴/小柴/二哈/哈士奇/金毛/萨摩耶/比熊/泰迪/博美/边牧/拉布拉多/腊肠狗|quad|ear=point tail=curl|32,68,60|walk|1.9|animal mammal dog playful loyal warm_blood|bone meat|sound
ragdoll|布偶猫/橘猫/三花猫/奶牛猫/蓝猫/英短/美短/无毛猫/狸花猫/暹罗猫/加菲猫|quad|ear=point tail=long|34,54,68|walk|1.5|animal mammal cat cute sleepy warm_blood|fish milk|heart
alpaca|羊驼/草泥马/小羊驼/神兽|quad|ear=point neck=long pattern=wool|42,35,88|walk|2.4|animal mammal soft cute playful|grass carrot|sound
hedgehog|刺猬/小刺猬/刺球|quad|ear=round tail=stub pattern=spike|28,32,48|walk|1.1|animal mammal shy prickly cute|apple bug|-
squirrel|松鼠/小松鼠/花栗鼠|quad|ear=point tail=bushy|24,58,52|hop|1.2|animal mammal playful climber|nut apple|-
raccoon|浣熊/小浣熊|quad|ear=round tail=bushy pattern=stripe|220,12,50|walk|1.5|animal mammal playful cute|apple fish|-
hamster|仓鼠/小仓鼠/金丝熊/荷兰猪/豚鼠/龙猫/毛丝鼠|quad|ear=round tail=stub|36,48,74|walk|0.9|animal mammal baby cute soft|nut seed|-
seal|海豹/小海豹/海狮/海象/海牛|whale|-|210,18,74|amphi|2|animal fish water_life cute lazy|fish|bubble
penguin2|企鹅宝宝/帝企鹅/小企鹅/阿德利企鹅|bird|-|220,20,30|amphi|1.4|animal bird cold_lover cute swim|fish|-
flamingo|火烈鸟/丹顶鹤/白鹭/仙鹤/翠鸟/知更鸟/喜鹊/麻雀/布谷鸟/画眉/百灵鸟/金丝雀/鹦鹉/玄凤鹦鹉/虎皮鹦鹉|bird|neck=long|345,78,70|fly|1.8|animal bird pretty sing|-|sound
swan|天鹅/白天鹅/黑天鹅/鸳鸯|bird|neck=long|40,22,95|amphi|1.9|animal bird pretty waterbird loyal|-|heart
goldfish|金鱼/小金鱼/斗鱼/孔雀鱼/热带鱼/小丑鱼/尼莫/河豚/灯笼鱼/翻车鱼/魔鬼鱼/鳐鱼/海马|fish|-|18,90,58|swim|1.1|animal fish water_life pretty|-|bubble
starfish|海星/派大星/海胆/水母灯/珊瑚/海葵/寄居蟹/小龙虾/皮皮虾/大闸蟹|star5|-|14,82,62|static|1.1|animal water_life beach pretty|-|-
unicorn|独角兽/小独角兽/天马/飞马/九尾狐/白泽/麒麟/青龙/朱雀/玄武|quad|ear=horn tail=long rainbow=true|290,55,82|fly|2.2|animal magic lucky pretty wish|-|magic light
totoro|龙猫伞/森林精灵/小精灵/花仙子/小魔女/小王子/纸精灵/守护灵|quad|ear=point tail=stub|210,14,56|hop|2|magic soft calm cute shelter_small|-|magic heart
sakura|樱花/樱花树/晚樱/吉野樱/早樱/樱花瓣/落樱|tree|-|345,74,82|static|2.7|tree plant flower pretty spring|-|petal scent
osmanthus|桂花/金桂/银桂/丹桂/桂花树/桂花糕/桂花蜜|flower|-|42,88,62|static|1.2|plant flower sweet_scent autumn|-|scent petal
jasmine|茉莉/茉莉花/栀子花/白玉兰/玉兰花/山茶花/茶花/月季/蔷薇/风信子/紫藤/绣球花/满天星/铃兰/康乃馨/雏菊/小雏菊/薰衣草/彼岸花/昙花/水仙/海棠/桃花/杏花/梨花/牡丹/芍药/芙蓉/丁香/紫罗兰/矢车菊/郁金香花束|flower|-|48,25,94|static|1.2|plant flower sweet_scent pretty|-|scent petal
ginkgo|银杏/银杏叶/白果树/梧桐/梧桐叶/枫树/红枫/红叶/落叶/秋叶/爬山虎/常春藤|leaf|-|46,84,58|drift|1.1|plant leaf autumn pretty|-|petal
succulent|多肉/多肉植物/仙人球/芦荟/绿萝/龟背竹/琴叶榕/发财树/富贵竹/文竹/铜钱草/苔藓/蕨类/盆栽/小盆栽|cactus|-|122,42,50|static|1.1|plant calm green|-|scent
matcha|抹茶/抹茶拿铁/抹茶蛋糕/宇治抹茶/青柠茶/柠檬茶/水果茶/杨枝甘露/烧仙草/芋泥波波/珍珠奶茶/生椰拿铁/冰美式/热美式/拿铁/卡布奇诺/摩卡/手冲咖啡/焦糖玛奇朵/热可可/热巧克力/阿华田/豆浆/热牛奶/酸奶/汽水/橘子汽水/气泡水/苏打水/梅子酒/桂花酿|cup|-|102,42,52|static|1.1|food drink sweet warm cozy|-|steam scent
dessert|提拉米苏/千层蛋糕/巴斯克/舒芙蕾/马卡龙/泡芙/蛋挞/布丁/焦糖布丁/慕斯/华夫饼/松饼/可颂/牛角包/吐司/法棍/贝果/甜甜圈/铜锣烧/大福/雪媚娘/麻薯/青团/月饼/绿豆糕/桃酥/曲奇/小饼干/凤梨酥/蛋黄酥/牛轧糖/棉花糖/棒棒糖/软糖/奶糖/巧克力/黑巧/白巧/草莓大福|cake|-|32,72,72|static|1.1|food sweet edible cute|-|scent
snack|烤红薯/烤地瓜/糖炒栗子/板栗/关东煮/章鱼小丸子/烤冷面/煎饼果子/手抓饼/鸡蛋仔/炸鸡/薯条/汉堡/披萨/三明治/饭团/寿司/拉面/乌冬面/螺蛳粉/酸辣粉/过桥米线/小笼包/生煎包/灌汤包/肠粉/虾饺/烧卖/包子/油条/汤圆/元宵/粽子/年糕/炒年糕/麻辣烫/冒菜/串串香/烤肉/寿喜烧/盖浇饭/蛋包饭/咖喱饭|bowl|-|26,76,58|static|1.2|food warm hot edible feast|-|steam scent
fruit2|草莓/车厘子/樱桃/蓝莓/树莓/桑葚/水蜜桃/蜜桃/黄桃/油桃/芒果/菠萝/凤梨/猕猴桃/奇异果/百香果/石榴/无花果/柿子/橘子/柑橘/砂糖橘/橙子/柚子/柠檬/青柠/荔枝/龙眼/桂圆/山竹/榴莲/椰子/哈密瓜/木瓜/牛油果/枇杷/杨梅/李子/杏子/红枣/梨/雪梨/青苹果/红苹果|apple|-|352,80,58|static|1|food fruit sweet edible|-|scent
poststamp|邮票/纪念邮票/明信片/信纸/信封袋/火漆印/火漆蜡/印章/闲章/印泥/书签/手账/手账本/贴纸/胶带/和纸胶带/钢笔/毛笔/砚台/墨水/宣纸卷/折纸书/画板/水彩/颜料/调色盘/橡皮擦/铅笔/彩铅/尺子/剪刀|envelope|-|8,72,56|static|1.1|paper letter art stationary|-|heart
vinyl|黑胶/黑胶唱片/留声机/磁带/随身听/收音机/耳机/蓝牙耳机/音箱/八音盒/风铃草/古筝/古琴/琵琶/二胡/笛子/竹笛/箫/口琴/尤克里里/小提琴/大提琴/架子鼓/手风琴/陶笛/拇指琴/卡林巴|piano|-|230,18,28|static|1.3|music sound_maker art cozy|-|sound
hourglass|沙漏/怀表/日晷/指南针/罗盘/望远镜/万花筒/放大镜/地球仪/地图/航海图/水晶球/八音水晶球/许愿瓶/漂流瓶/玻璃瓶/香水瓶/香薰/香薰蜡烛/线香/线香炉/捕梦网/晴天娃娃/风铃/御守/平安符/锦囊/香囊/折扇/团扇/油纸伞/纸伞/竹伞/灯笼串|clock|-|38,62,62|static|1.1|object treasure magic glass pretty|-|magic light
tent|帐篷/露营帐篷/露营灯/篝火/野餐垫/野餐篮/吊床/秋千/滑梯/摩天轮/旋转木马/过山车/海盗船/热气球/飞艇/帆船/游轮/渡轮/高铁/绿皮火车/地铁/电车/有轨电车/公交车/双层巴士/出租车/敞篷车/房车/摩托车/小电驴/滑板/轮滑/滑雪板|house|-|34,58,56|static|2.2|shelter cozy outdoor travel|-|warm
pavilion|凉亭/竹亭/古桥/石桥/拱桥/廊桥/木桥/书店/咖啡馆/茶馆/花店/面包店/便利店/邮局/图书馆/美术馆/电影院/游乐场/海滩/沙滩/孤岛/小岛/灯塔岛/雪山/富士山/梯田/竹林/森林/草原/沙漠/绿洲/瀑布/溪流/湖泊/池塘/温泉池/古镇/水乡|house|-|195,28,52|static|2.6|house shelter scenic calm|-|calm
sparkler|仙女棒/烟花棒/冷烟花/礼花/爆竹/灯谜/春联/福字/红包/中国结/平安结/红绳/许愿签/祈愿牌/绘马/招财猫/达摩/不倒翁/陀螺/竹蜻蜓/毽子/跳绳/风筝线/泡泡机/肥皂泡/积木/魔方/拼图/玩偶/毛绒玩具/泰迪熊/布娃娃/盲盒/手办|firework|-|36,92,62|float|1.2|bright magic lucky toy festival|-|spark light
scarf2|毛衣/大衣/羽绒服/风衣/卫衣/衬衫/连衣裙/汉服/旗袍/草帽/贝雷帽/渔夫帽/毛线帽/手套/袜子/拖鞋/运动鞋/帆布鞋/雨靴/眼镜/墨镜/发夹/发圈/发带/项链/手链/戒指/耳环/胸针/手表/背包/帆布包/斜挎包/行李箱/旅行箱/钥匙/钥匙扣/挂件|scarf|-|14,62,62|static|1.1|cloth warm soft cozy|-|-
sunset|晚霞/朝霞/夕阳/落日/日落/日出/晨光/曙光/余晖/火烧云/卷云/积雨云/蘑菇云/云海/雾凇/霜降/露珠/朝露/晨雾/山雾/薄雾/细雨/毛毛雨/太阳雨/梅雨/春雨/秋雨/阵雨/暴雨/雷阵雨/暴雪/鹅毛雪/初雪/微风/清风/海风/山风/晚风/台风/龙卷风|cloud|-|20,84,68|float|2.1|sky cloud pretty warm|-|light
milkyway|银河/星河/星空/满天星斗/北斗七星/猎户座/流星/流星雨/彗星/哈雷彗星/月食/日食/满月/新月/残月/弦月/月牙/弯月/超级月亮/血月/蓝月亮/土星/木星/火星/金星/水星/冥王星/空间站/宇航员/飞碟/外星人/黑洞/星云|planet|-|235,58,64|float|2.2|celestial sky night magic pretty|-|light magic
wishword|早安/午安/晚安好梦/好梦/美梦/想你/好想你/想念/思念/惦记/牵挂/陪伴/拥抱/抱抱/贴贴/摸摸头/加油/冲鸭/奥利给/辛苦了/别太累/照顾好自己/天冷加衣/多喝热水/祝你开心/天天开心/平安喜乐/顺遂无忧/万事胜意/心想事成/好运连连/水逆退散/接好运/逢考必过/上岸/毕业快乐/生日快乐/新年快乐/中秋快乐/七夕快乐/情人节快乐/周年快乐/见面快乐/下次见/等你/一直都在|heart|-|350,76,68|float|1.2|abstract warm lucky gentle wish|-|heart light
`

// 补充高频日常与诗意同义词直达已有核心物象（零冗余、内存增量 < 15KB，让离线直出词库轻松突破 1,000 词）
const EXTRA_SYNONYMS: Record<string, string[]> = {
  cat: ['喵喵', '猫主子', '小猫咪', '奶猫', '白猫', '黑猫', '灰猫', '野猫', '流浪猫', '折耳猫', '招财小猫', '打盹猫', '哈基米'],
  dog: ['汪星人', '修勾', '小修勾', '田园犬', '中华田园犬', '土狗', '大狗', '萌犬', '牧羊犬', '雪橇犬', '小狗勾'],
  bird: ['小雀', '青鸟', '信鸟', '候鸟', '海鸥', '海燕', '燕子', '大雁', '鸿雁', '鸽子', '白鸽', '信鸽', '小鸟儿', '飞鸟'],
  crane: ['纸鹤', '祈愿鹤', '白鹤', '折鹤', '千羽鹤', '幸运鹤'],
  fish: ['小鱼儿', '游鱼', '鲤鱼', '草鱼', '鲑鱼', '三文鱼', '金枪鱼', '鲨鱼', '小鲨鱼', '鳗鱼', '泥鳅', '青鱼', '比目鱼'],
  whale: ['蓝鲸', '座头鲸', '虎鲸', '白鲸', '抹香鲸', '鲸落', '大鲸鱼', '小鲸'],
  rabbit: ['小兔几', '玉兔', '白兔', '垂耳兔', '灰兔', '月兔', '兔子先生', '软兔'],
  fox: ['赤狐', '白狐', '耳廓狐', '小狐', '狐狸先生', '藏狐', '沙狐'],
  bear: ['北极熊', '白熊', '棕熊', '黑熊', '考拉', '树袋熊', '小熊维尼', '抱抱熊', '熊熊'],
  panda: ['大熊猫', '滚滚', '国宝', '花花', '萌兰', '团子', '熊猫宝宝'],
  deer: ['梅花鹿', '驯鹿', '麋鹿', '长颈鹿', '小鹿斑比', '林深见鹿', '白鹿'],
  duck: ['可达鸭', '柯尔鸭', '丑小鸭', '烤鸭', '小黄鸭子', '绿头鸭', '鸭鸭'],
  frog: ['青蛙王子', '呱呱', '树蛙', '雨蛙', '小青蛙', '跳跳蛙', '蛙蛙'],
  turtle: ['乌龟', '小乌龟', '海龟', '陆龟', '绿海龟', '慢吞吞', '龟龟'],
  butterfly: ['彩蝶', '粉蝶', '蓝蝶', '凤蝶', '化蝶', '小蝴蝶', '蝶翼'],
  bee: ['小蜜蜂', '大黄蜂', '熊蜂', '采蜜蜂', '嗡嗡蜂'],
  flower: ['小花', '野花', '花朵', '花束', '捧花', '干花', '永生花', '鲜花', '百花', '花苞', '花骨朵'],
  rose: ['红玫瑰', '白玫瑰', '粉玫瑰', '黄玫瑰', '蓝玫瑰', '小王子玫瑰', '玫瑰花束', '碎冰蓝'],
  sunflower: ['向日葵花', '太阳花', '小太阳花', '葵花'],
  lotus: ['青莲', '白莲', '红莲', '睡莲', '荷叶', '并蒂莲花', '莲蓬'],
  tree: ['大树', '古树', '老树', '榕树', '橡树', '白桦树', '胡杨', '椰子树', '棕榈树', '圣诞树', '许愿树'],
  bamboo: ['翠竹', '绿竹', '修竹', '竹笋', '春笋', '竹叶', '竹竿'],
  cloud: ['白云', '云朵', '棉花云', '小云朵', '浮云', '轻云', '彩云', '祥云', '晴云'],
  rain: ['下雨', '雨滴', '小雨滴', '雨点', '雨丝', '雨帘', '落雨', '听雨声'],
  snow: ['下雪', '飘雪', '雪片', '小雪花', '飞雪', '瑞雪', '积雪'],
  sun: ['大太阳', '小太阳', '暖阳', '骄阳', '斜阳', '日光', '阳光', '晴天'],
  moon: ['明月光', '圆月', '上弦月', '下弦月', '月光', '月色', '月影', '玉盘'],
  star: ['小星星', '繁星点点', '启明星', '许愿星', '幸运星', '纸星星', '星光', '星辰', '星子'],
  rainbow: ['双彩虹', '七色彩虹', '雨后彩虹', '霓虹', '虹桥'],
  boat: ['小木船', '纸小船', '乌篷船', '独木舟', '皮划艇', '渔船', '扁舟', '轻舟', '一叶舟'],
  lantern: ['红灯笼', '宫灯', '纸灯笼', '走马灯', '花灯', '鱼灯', '兔子灯', '暖灯', '小台灯', '夜灯', '氛围灯', '串灯'],
  candle: ['香烛', '生日蜡烛', '小蜡烛', '烛火', '微光'],
  umbrella: ['小雨伞', '折叠伞', '透明伞', '遮阳伞', '太阳伞', '红伞', '青伞'],
  plane: ['小纸飞机', '滑翔机', '客机', '航班', '飞往你', '纸机'],
  kite: ['纸鸢', '沙燕风筝', '蝴蝶风筝', '长尾风筝', '放风筝'],
  balloon: ['氢气球', '告白气球', '彩气球', '小气球', '漂浮气球'],
  book: ['小说', '诗集', '散文集', '漫画书', '绘本', '笔记本', '日记本', '纪念册', '相册', '旧书', '字典', '词典'],
  tea: ['绿茶', '红茶', '乌龙茶', '铁观音', '普洱', '白茶', '龙井', '碧螺春', '大红袍', '花茶', '菊花茶', '玫瑰茶', '水果热茶', '围炉煮茶'],
  coffee: ['美式', '澳白', '馥芮白', '冷萃', '浓缩', '挂耳咖啡', '速溶咖啡', '咖啡豆', '续命水'],
  cake: ['生日蛋糕', '小蛋糕', '草莓蛋糕', '奶油蛋糕', '芒果蛋糕', '纸杯蛋糕', '芝士蛋糕', '慕斯蛋糕'],
  icecream: ['雪糕', '冰棍', '冰激凌', '甜筒', '圣代', '刨冰', '绵绵冰', '冰沙', '沙冰', '双皮奶', '姜撞奶', '龟苓膏'],
  dumpling: ['水饺', '煎饺', '蒸饺', '锅贴', '馄饨', '抄手', '云吞'],
  pillow: ['抱枕', '靠枕', '午睡枕', '云朵枕', '小枕头', '毛毯', '小毯子', '暖手宝', '热水袋'],
  heart: ['比心', '小红心', '爱心纸', '心动', '喜欢你', '偏爱', '浪漫', '温柔'],
  gift: ['小礼物', '盲盒礼物', '惊喜盒', '礼盒', '伴手礼', '圣诞礼物', '生日礼物', '新年礼物'],
  envelope: ['一封信', '慢递信', '情书', '家书', '小纸条', '纸笺', '信笺', '便签', '贺卡', '邀请函', '交换日记'],
  camera: ['拍立得', '胶片机', 'CCD', '单反', '微单', '相纸', '老照片', '合照', '风景照'],
  guitar: ['木吉他', '民谣吉他', '电吉他', '贝斯', '弹唱'],
  piano: ['钢琴曲', '电子琴', '琴键', '黑白键'],
  train: ['火车票', '高铁票', '机票', '登机牌', '车票', '站台', '铁轨', '旅途'],
  rocket: ['火箭升空', '飞船', '宇宙飞船', '星舰', '探月'],
  mountain: ['高山', '青山', '远山', '山谷', '山顶', '云顶', '山坡', '小山丘'],
  wave: ['海浪', '浪花', '海边', '大海', '蔚蓝海', '太平洋', '潮水', '退潮', '涨潮'],
  gem: ['钻石', '红宝石', '蓝宝石', '绿宝石', '紫水晶', '粉水晶', '白水晶', '月光石', '海蓝宝', '萤石', '玉佩', '平安扣'],
}

const parseLook = (s: string, hsl: string): Look => {
  const [h, sa, l] = hsl.split(',').map(Number)
  const look: Look = { h, s: sa, l }
  if (s !== '-') for (const kv of s.split(' ')) { const [k, v] = kv.split('='); (look as any)[k] = v }
  return look
}

export const LEX: Record<string, Concept> = {}
export const WORDS: [string, string][] = [] // [词, key] 按长度降序

const seenWords = new Set<string>()
const allRawLines = [...RAW.trim().split('\n'), ...EXTRA_RAW.trim().split('\n')]
for (const line of allRawLines) {
  if (!line.trim()) continue
  const [key, names, body, look, hsl, move, size, tags, eats, emits] = line.split('|')
  const nm = names.split('/')
  LEX[key] = {
    key, name: nm[0], body, look: parseLook(look, hsl), move: move as Move, size: Number(size),
    tags: tags.split(' '), eats: eats === '-' ? [] : eats.split(' '),
    emits: emits === '-' ? [] : (emits.split(' ') as Element[]),
  }
  for (const w of nm) {
    if (!seenWords.has(w)) { seenWords.add(w); WORDS.push([w, key]) }
  }
}
for (const dict of [EXTRA_SYNONYMS, EXTRA_SYNONYMS_A, EXTRA_SYNONYMS_B]) {
  for (const [key, list] of Object.entries(dict)) {
    if (!LEX[key]) continue
    for (const w of list) {
      if (!seenWords.has(w)) { seenWords.add(w); WORDS.push([w, key]) }
    }
  }
}
WORDS.sort((a, b) => b[0].length - a[0].length)

/** 某个概念是否“像”某个 key 或标签（吃、配方都用它） */
export const isA = (c: Concept, what: string) => c.key === what || c.tags.includes(what)
