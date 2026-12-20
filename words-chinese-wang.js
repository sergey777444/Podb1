/* Китайский — Ван Юньдун. Слово: [иероглиф, пиньинь, перевод] */
window.ZH_WANG = [
  { id: 'w1', short: 'Основные', title: 'Основные слова', words: [['是','shì','связка есть; быть; являться'],['哪','nǎ','какой'],['国','guó','страна, государство'],['人','rén','человек'],['从','cóng','из; от; с'],['哪儿 / 哪里','nǎr ér / nǎlǐ','где?, куда?'],['来','lái','прийти, приехать']] },
  { id: 'w2', short: 'Страны', title: 'Страны', words: [['俄罗斯','é luó sī','Россия'],['中国','zhōng guó','Китай'],['白俄罗斯','bái é luó sī','Беларусь'],['美国','měi guó','США'],['英国','yīng guó','Великобритания'],['法国','fǎ guó','Франция'],['加拿大','jiā ná dà','Канада'],['韩国','hán guó','Южная Корея'],['日本','rì běn','Япония'],['新加坡','xīn jiā pō','Сингапур'],['马来西亚','mǎ lái xī yà','Малайзия'],['澳大利亚','ào dà lì yà','Австралия']] },
  { id: 'w3', short: 'Еда', title: 'Еда', words: [['包子','bāo zi','баоцзы'],['饺子','jiǎo zi','пельмени'],['面条','miàn tiáo','лапша'],['馒头','mán tou','паровые хлебцы'],['米饭','mǐ fàn','рис']] },
  { id: 'w4', short: 'Напитки и фрукты', title: 'Напитки и фрукты', words: [['水','shuǐ','вода'],['茶','chá','чай'],['牛奶','niú nǎi','молоко'],['咖啡','kā fēi','кофе'],['可乐','kě lè','кока-кола'],['果汁','guǒ zhī','сок'],['汽水','qì shuǐ','газировка'],['草莓','cǎo méi','клубника'],['西瓜','xī guā','арбуз'],['苹果','píng guǒ','яблоко'],['葡萄','pú táo','виноград'],['橙子','chéng zi','апельсин'],['香蕉','xiāng jiāo','банан'],['橘子','jú zi','мандарин']] },
  { id: 'w5', short: 'Места', title: 'Места', words: [['邮局','yóu jú','почта'],['学校','xué xiào','школа'],['银行','yín háng','банк'],['博物馆','bó wù guǎn','музей'],['公交车站','gōng jiāo chē zhàn','остановка'],['公园','gōng yuán','парк'],['商店','shāng diàn','магазин'],['电影院','diàn yǐng yuàn','кинотеатр'],['图书馆','tú shū guǎn','библиотека'],['大学','dà xué','ВУЗ'],['餐厅','cān tīng','ресторан'],['饭馆','fàn guǎn','кафе'],['酒店','jiǔ diàn','отель'],['药店','yào diàn','аптека'],['医院','yīyuàn','больница']] },
  { id: 'w6', short: 'Глаголы', title: 'Глаголы и слова места', words: [['去','qù','идти, проходить'],['哪儿 / 哪里','nǎr / nǎlǐ','где, куда'],['在','zài','находиться, в, на']] }
];

/* Конспект: правила тонов и диалог */
window.ZH_NOTES = `
<div class="legend"><span class="t1">1 тон ā</span><span class="t2">2 тон á</span><span class="t3">3 тон ǎ</span><span class="t4">4 тон à</span></div>
<h2 style="margin:20px 0 10px;font:800 22px var(--serif)">声调 <small class="ml">изменение тонов</small></h2>

<div class="box rule"><h3>Правило № 1: изменение 3-го тона в сочетании 2 слогов</h3>
<p>Когда рядом два слога 3-м тоном, первый меняем на 2-й тон. Известный пример — <b class="zh" data-p="你好 [nǐ hǎo]"></b>. Фактически мы всегда произносим <b data-p="[ní hǎo]"></b>, т.е. <b data-p="[nǐ]"></b> меняется с 3-го на 2-й.</p></div>

<div class="box rule"><h3>Правило № 4: изменение тона 不 <span class="ml">(不的变调)</span></h3>
<p>Отрицательная частица 不 произносится 4-м тоном, но если после неё слог тоже 4-го тона, 不 меняется на 2-й (восходящий).</p>
<div class="callout">不 + 4-й тон → <b data-p="bú"></b> (2-й тон)</div>
<div class="ex"><span class="zh">不是</span><span class="p" data-p="[bù shì] → [bú shì]"></span></div>
<div class="ex"><span class="zh">不要</span><span class="p" data-p="[bù yào] → [bú yào]"></span></div>
<div class="ex"><span class="zh">不去</span><span class="p" data-p="[bù qù] → [bú qù]"></span></div></div>

<div class="box rule"><h3>Правило № 5: изменение тона 一 <span class="p" data-p="(yī)"></span> <span class="ml">(一的变调)</span></h3>
<p>Основной тон 一 (yī) — первый. Именно в первом тоне он произносится изолированно и как порядковое числительное.</p>
<div class="callout"><b>一 + 1, 2, 3 тон → 4-й тон</b></div>
<div class="ex"><span class="zh">一天</span><span class="p" data-p="yī tiān – yì tiān"></span><span class="r">один день</span></div>
<div class="callout"><b>一 + 4-й тон → 2-й тон</b> (yī + 4-й тон = yí)</div>
<div class="ex"><span class="zh">一个</span><span class="p" data-p="yī gè – yí gè"></span><span class="r">одна штука</span></div>
<div class="callout"><b>Номера телефонов</b> (1 читается yāo)</div>
<div class="phone">13917264636</div>
<div class="phone" data-p="yāo sān jiǔ yāo qī èr liù sì liù sān liù"></div></div>

<h2 style="margin:24px 0 10px;font:800 22px var(--serif)">对话 <small class="ml">диалог</small></h2>
<div class="qa">
<div class="q"><div class="h">你是哪国人?</div><div class="p" data-p="nǐ shì nǎ guó rén ?"></div><div class="r">Ты из какой страны?</div></div>
<div class="a"><div class="h">我是俄罗斯人。</div><div class="p" data-p="wǒ shì é luó sī rén ."></div><div class="r">Я из России.</div></div>
<div class="q"><div class="h">你从哪儿/里来?</div><div class="p" data-p="nǐ cóng nǎr ér / lǐ lái ?"></div><div class="r">Откуда ты приехал?</div></div>
<div class="a"><div class="h">我从米阿斯来。</div><div class="p" data-p="wǒ cóng mǐ ā sī lái ."></div><div class="r">Я приехал из Миасса.</div></div>
<div class="a"><div class="h">车里雅宾斯克</div><div class="p" data-p="chē lǐ yǎ bīn sī kè"></div><div class="r">Челябинск</div></div>
</div>`;
