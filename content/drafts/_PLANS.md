# Batch plans (temporary working file)

Slot notation: `N. TYPE / difficulty / regionTag - draft prompt -> expected answer`.
FT = free_text, MC = multiple_choice (pos = position of correct option), TF = true_false, NUM = numerical.

## geography-001 (category: "Geography", file: geography-001.json)

1. FT / easy / uk - What is the highest mountain in the United Kingdom? -> Ben Nevis
2. FT / easy / international - Which is the largest of the world's oceans? -> Pacific Ocean (accept "Pacific", "The Pacific")
3. FT / medium / uk - In which English county is the Lake District National Park? -> Cumbria
4. FT / medium / international - What is the capital city of Canada? -> Ottawa
5. FT / hard / international - Which Siberian lake is the deepest lake in the world? -> Lake Baikal (accept "Baikal")
6. MC / easy / international / pos 3 - On which continent is the Sahara desert? -> Africa
7. MC / medium / uk / pos 1 - Which is the largest lake in the United Kingdom by surface area? -> Lough Neagh (others: Loch Lomond, Windermere, Loch Ness)
8. MC / hard / international / pos 4 - Which is the smallest country on the African mainland? -> The Gambia (others e.g. Eswatini, Djibouti, Rwanda)
9. TF / medium / uk - True or false: Loch Ness holds more fresh water than all the lakes of England and Wales combined. -> true
10. NUM / medium / international - How many countries share a land border with Germany? -> 9, unit "countries"

## history-001 (category: "History", file: history-001.json)

1. FT / easy / uk - Which English king had six wives? -> Henry VIII (accept "Henry the Eighth", "King Henry VIII", "Henry 8th")
2. FT / easy / international - Which passenger liner sank on her maiden voyage in April 1912 after striking an iceberg? -> Titanic (accept "RMS Titanic", "The Titanic")
3. FT / medium / uk - Which charter did King John seal at Runnymede in 1215? -> Magna Carta
4. FT / medium / international - Who was the first woman to win a Nobel Prize? -> Marie Curie
5. FT / hard / international - Which city in modern-day Peru was the capital of the Inca Empire? -> Cusco (accept "Cuzco")
6. MC / medium / uk / pos 2 - In which year did the Great Fire of London break out? -> 1666 (others 1605, 1688, 1707)
7. MC / easy / international / pos 3 - In which year did the Second World War end? -> 1945 (others 1918, 1939, 1953)
8. MC / hard / uk / pos 1 - Who was the last English king to die in battle? -> Richard III (others Harold II, Henry V, Charles I)
9. TF / medium / international - True or false: the Hundred Years' War lasted exactly one hundred years. -> false (1337-1453, 116 years)
10. NUM / medium / international - In which year did the Berlin Wall fall? -> 1989, unit "year"

## sport-001 (category: "Sport", file: sport-001.json)

1. FT / easy / uk - Which south-west London venue hosts tennis's oldest Grand Slam tournament each summer? -> Wimbledon (accept "All England Club", "All England Lawn Tennis and Croquet Club", "The All England Club")
2. FT / easy / international - In which sport might a player score with a slam dunk? -> Basketball
3. FT / medium / uk - Which Scottish town in Fife is known as the Home of Golf? -> St Andrews (accept "Saint Andrews")
4. FT / medium / international - Which country won the 2022 men's FIFA World Cup? -> Argentina
5. FT / hard / international - Which Japanese city hosted the 1998 Winter Olympic Games? -> Nagano
6. MC / easy / international / pos 2 - What colour jersey is worn by the overall leader of the Tour de France? -> Yellow (others Green, White, Red)
7. MC / medium / uk / pos 4 - In which city is the Crucible Theatre, home of the World Snooker Championship? -> Sheffield (others Leeds, Nottingham, Manchester)
8. MC / medium / uk / pos 1 - Who in 1954 became the first person to run a mile in under four minutes? -> Roger Bannister (others Chris Chataway, Chris Brasher, Sebastian Coe)
9. TF / medium / international - True or false: an Olympic gold medal is made of solid gold. -> false (mostly silver, plated with at least 6 g of gold)
10. NUM / hard / international - In which year were the first modern Olympic Games held in Athens? -> 1896, unit "year"

## film-001 (category: "Film", file: film-001.json)

1. FT / easy / international - In Disney's The Lion King, what is the name of Simba's father? -> Mufasa
2. FT / easy / uk - Which Aardman duo, an inventor and his dog, star in The Wrong Trousers? -> Wallace and Gromit (accept "Wallace & Gromit")
3. FT / medium / international - Which director made Jaws, E.T. the Extra-Terrestrial and Jurassic Park? -> Steven Spielberg (accept "Spielberg")
4. FT / medium / uk - Which London-born director made Psycho, Vertigo and The Birds? -> Alfred Hitchcock (accept "Hitchcock", "Sir Alfred Hitchcock")
5. FT / hard / international - Which 1927 film starring Al Jolson is regarded as the first feature-length "talkie"? -> The Jazz Singer (accept "Jazz Singer")
6. MC / easy / international / pos 4 - Which film series features the space ranger Buzz Lightyear? -> Toy Story
7. MC / medium / uk / pos 2 - Which actor played James Bond in the first official film, Dr. No, in 1962? -> Sean Connery (others Roger Moore, George Lazenby, David Niven)
8. MC / hard / international / pos 1 - Which film won the first Academy Award for Best Animated Feature? -> Shrek (others Monsters, Inc., Spirited Away, Finding Nemo)
9. TF / medium / international - True or false: The Lord of the Rings: The Return of the King won every one of the eleven Oscars for which it was nominated. -> true
10. NUM / medium / uk - How many films make up the original Harry Potter film series? -> 8, unit "films"

## television-001 (category: "Television", file: television-001.json)

1. FT / easy / uk - In which fictional London borough is EastEnders set? -> Walford
2. FT / easy / international - In which fictional town do The Simpsons live? -> Springfield
3. FT / medium / uk - In which Devon seaside resort is the sitcom Fawlty Towers set? -> Torquay
4. FT / medium / international - Which sitcom set in Seattle was a spin-off from Cheers? -> Frasier
5. FT / hard / uk - Who was the first actor to play the Doctor in Doctor Who, in 1963? -> William Hartnell (accept "Hartnell")
6. MC / medium / uk / pos 3 - Who was the original host of the UK version of Who Wants to Be a Millionaire? -> Chris Tarrant (others Noel Edmonds, Bruce Forsyth, Les Dennis; do not use Jeremy Clarkson, who hosted later)
7. MC / easy / international / pos 1 - What breed of dog is Scooby-Doo? -> Great Dane (if not directly sourceable, ask instead which cartoon features Mystery Inc. / Shaggy and his Great Dane -> Scooby-Doo)
8. MC / hard / international / pos 2 - In which year was Sesame Street first broadcast? -> 1969 (others 1959, 1965, 1974)
9. TF / medium / international - True or false: the original Star Trek television series ran for only three seasons. -> true
10. NUM / medium / international - How many seasons of the sitcom Friends were made? -> 10, unit "seasons"

## music-001 (category: "Music", file: music-001.json)

1. FT / easy / uk - Which Liverpool band was made up of John, Paul, George and Ringo? -> The Beatles (accept "Beatles")
2. FT / easy / international - Which Swedish group won the 1974 Eurovision Song Contest with "Waterloo"? -> ABBA
3. FT / medium / uk - Which British singer's studio albums are titled 19, 21, 25 and 30? -> Adele
4. FT / medium / international - Which Italian composer wrote The Four Seasons? -> Antonio Vivaldi (accept "Vivaldi")
5. FT / hard / international - Which violin maker from Cremona, who died in 1737, gave his name to the world's most prized violins? -> Antonio Stradivari (accept "Stradivari", "Stradivarius")
6. MC / easy / international / pos 2 - To which family of instruments does the trumpet belong? -> Brass (others Woodwind, Percussion, Strings)
7. MC / medium / uk / pos 4 - Which band released the 1995 album (What's the Story) Morning Glory? -> Oasis (others Blur, Pulp, Suede)
8. MC / hard / uk / pos 1 - Which English composer wrote the Pomp and Circumstance marches? -> Edward Elgar (others Gustav Holst, Ralph Vaughan Williams, Benjamin Britten)
9. TF / medium / international - True or false: Wolfgang Amadeus Mozart was born in Vienna. -> false (Salzburg)
10. NUM / medium / international - How many lines make up a standard musical stave? -> 5, unit "lines"

## science-nature-001 (category: "Science & Nature", file: science-nature-001.json)

1. FT / easy / international - Which gas do plants take in from the air to make food by photosynthesis? -> Carbon dioxide (accept "CO2")
2. FT / easy / international - Which is the largest planet in our solar system? -> Jupiter
3. FT / medium / uk - Which English naturalist set out his theory of evolution in On the Origin of Species? -> Charles Darwin (accept "Darwin")
4. FT / medium / international - What is the hardest known natural substance (or hardest natural mineral)? -> Diamond
5. FT / hard / international - What word describes animals that are mainly active at dawn and dusk? -> Crepuscular
6. MC / easy / international / pos 3 - Which is the largest animal ever known to have lived? -> Blue whale
7. MC / medium / uk / pos 2 - Which is the only venomous snake native to Britain? -> Adder (others Grass snake, Smooth snake, Slow worm)
8. MC / hard / uk / pos 4 - Which English physicist discovered the electron in 1897? -> J. J. Thomson (others Ernest Rutherford, James Chadwick, Michael Faraday)
9. TF / medium / uk - True or false: Dolly the sheep, the first mammal cloned from an adult cell, was born in Scotland. -> true
10. NUM / medium / international - How many hearts does an octopus have? -> 3, unit "hearts"

## food-drink-001 (category: "Food & Drink", file: food-drink-001.json)

1. FT / easy / international - Which fruit is the main ingredient of guacamole? -> Avocado
2. FT / easy / uk - Which cheese takes its name from a village and gorge in Somerset? -> Cheddar
3. FT / medium / uk - Which Scottish dish is traditionally served with neeps and tatties? -> Haggis (do NOT mention Burns Night or Robert Burns in the prompt)
4. FT / medium / international - Which spice, taken from a crocus flower, is the most expensive in the world by weight? -> Saffron
5. FT / hard / international - What Japanese word names the savoury "fifth taste"? -> Umami
6. MC / easy / international / pos 2 - Which Italian city is regarded as the birthplace of pizza? -> Naples (others Rome, Venice, Florence)
7. MC / medium / uk / pos 3 - Which Leicestershire town is famous for its pork pies? -> Melton Mowbray
8. MC / hard / international / pos 1 - Which grape variety is used to make Chablis? -> Chardonnay (others Sauvignon Blanc, Pinot Grigio, Riesling)
9. TF / medium / international - True or false: despite the name, peanuts are legumes rather than true nuts. -> true
10. NUM / medium / uk - How many pints are there in an imperial gallon? -> 8, unit "pints"

## literature-001 (category: "Literature", file: literature-001.json)

1. FT / easy / uk - Which author created the detective Sherlock Holmes? -> Arthur Conan Doyle (accept "Sir Arthur Conan Doyle", "Conan Doyle")
2. FT / easy / international - Which Danish author wrote The Little Mermaid and The Ugly Duckling? -> Hans Christian Andersen
3. FT / medium / uk - Which of the Bronte sisters wrote Wuthering Heights? -> Emily Brontë (accept "Emily Bronte", "Emily")
4. FT / medium / international - Which Russian author wrote War and Peace? -> Leo Tolstoy (accept "Tolstoy", "Lev Tolstoy")
5. FT / hard / international - Which Colombian author wrote One Hundred Years of Solitude? -> Gabriel García Márquez (accept "Gabriel Garcia Marquez", "García Márquez", "Garcia Marquez")
6. MC / easy / international / pos 4 - In Herman Melville's novel, what kind of creature is Moby Dick? -> Whale (others Shark, Giant squid, Sea serpent)
7. MC / medium / uk / pos 1 - In which Charles Dickens novel does Miss Havisham appear? -> Great Expectations
8. MC / hard / uk / pos 3 - Who wrote the dystopian novel Brave New World? -> Aldous Huxley (others George Orwell, H. G. Wells, Anthony Burgess)
9. TF / medium / international - True or false: Bram Stoker, the author of Dracula, was born in Ireland. -> true (Dublin)
10. NUM / medium / international - How many lines are there in a sonnet? -> 14, unit "lines"

## technology-gaming-001 (category: "Technology & Gaming", file: technology-gaming-001.json)

1. FT / easy / international - Which company makes the iPhone? -> Apple (accept "Apple Inc.", "Apple Inc")
2. FT / easy / international - Which Nintendo character is a plumber with a brother called Luigi? -> Mario (accept "Super Mario")
3. FT / medium / uk - Which British computer scientist invented the World Wide Web in 1989? -> Tim Berners-Lee (accept "Sir Tim Berners-Lee", "Tim Berners Lee", "Berners-Lee")
4. FT / medium / international - What does the abbreviation USB stand for? -> Universal Serial Bus
5. FT / hard / uk - Which English mathematician, Lord Byron's daughter, is often called the first computer programmer? -> Ada Lovelace (accept "Lovelace", "Ada, Countess of Lovelace", "Ada King", "Ada Byron")
6. MC / easy / international / pos 1 - Which puzzle video game involves arranging falling blocks to complete lines? -> Tetris
7. MC / medium / uk / pos 3 - Which home computer did Sinclair Research launch in Britain in 1982? -> ZX Spectrum (others BBC Micro, Amstrad CPC 464, Commodore 64)
8. MC / hard / international / pos 2 - Which Japanese company created the arcade game Pac-Man in 1980? -> Namco (others Nintendo, Taito, Sega)
9. TF / medium / uk - True or false: the original Grand Theft Auto game was developed in Dundee, Scotland. -> true (DMA Design)
10. NUM / medium / international - How many bits are there in a byte? -> 8, unit "bits"

## british-culture-001 (category: "British Culture", file: british-culture-001.json)

Note: this category is UK-specific by definition, so every question here is tagged ["uk"].

1. FT / easy / uk - Who is the patron saint of England? -> Saint George (accept "St George", "St. George", "George")
2. FT / easy / uk - By what two-word name is the national flag of the United Kingdom popularly known? -> Union Jack (accept "Union Flag", "The Union Jack", "The Union Flag")
3. FT / medium / uk - On which date is Bonfire Night celebrated? -> 5 November (accept "5th November", "November 5", "November 5th", "the fifth of November", "5 Nov")
4. FT / medium / uk - Which Scottish poet's birthday is celebrated with a traditional supper on 25 January? -> Robert Burns (accept "Burns", "Rabbie Burns", "Robbie Burns")
5. FT / hard / uk - Which Mayfair street is world famous for bespoke tailoring? -> Savile Row
6. MC / easy / uk / pos 3 - Which food is traditionally eaten on Shrove Tuesday? -> Pancakes (others Hot cross buns, Mince pies, Simnel cake)
7. MC / medium / uk / pos 1 - Which plant is the national emblem of Scotland? -> Thistle (others Heather, Daffodil, Shamrock)
8. MC / hard / uk / pos 4 - Which English city hosts the historic Goose Fair each autumn? -> Nottingham (others York, Norwich, Lincoln)
9. TF / medium / uk - True or false: Trooping the Colour marks the sovereign's official birthday. -> true
10. NUM / medium / uk - According to tradition, at least how many ravens must be kept at the Tower of London? -> 6, unit "ravens"

## entertainment-celebrities-001 (category: "Entertainment & Celebrities", file: entertainment-celebrities-001.json)

1. FT / easy / uk - Which Geordie presenting duo host I'm a Celebrity... Get Me Out of Here! and Saturday Night Takeaway? -> Ant and Dec (accept "Ant & Dec", "Anthony McPartlin and Declan Donnelly")
2. FT / easy / international - Which American singer-songwriter's fans are known as Swifties? -> Taylor Swift
3. FT / medium / uk - By what stage name is Reginald Kenneth Dwight better known? -> Elton John (accept "Sir Elton John")
4. FT / medium / international - Which Barbados-born singer had hits with "Umbrella" and "Diamonds"? -> Rihanna
5. FT / hard / international - Which Hollywood star of Rear Window and High Society became Princess of Monaco in 1956? -> Grace Kelly (accept "Princess Grace", "Princess Grace of Monaco")
6. MC / easy / international / pos 2 - Which actor plays Captain Jack Sparrow in the Pirates of the Caribbean films? -> Johnny Depp (others Orlando Bloom, Brad Pitt, Keanu Reeves)
7. MC / medium / uk / pos 4 - Which British city hosted the 2023 Eurovision Song Contest on behalf of Ukraine? -> Liverpool (others Glasgow, Manchester, Birmingham)
8. MC / hard / uk / pos 1 - Who was the original host of the BBC panel show Have I Got News for You? -> Angus Deayton (others Clive Anderson, Stephen Fry, Jeremy Paxman)
9. TF / medium / international - True or false: Marilyn Monroe was born with the name Norma Jeane Mortenson. -> true
10. NUM / medium / international - An "EGOT" winner has won how many different major American entertainment awards? -> 4, unit "awards"

## arts-culture-001 (category: "Arts & Culture", file: arts-culture-001.json)

1. FT / easy / international - Which Dutch artist painted Sunflowers and The Starry Night? -> Vincent van Gogh (accept "Van Gogh")
2. FT / easy / international - Which Tchaikovsky ballet features the Sugar Plum Fairy? -> The Nutcracker (accept "Nutcracker")
3. FT / medium / uk - Which anonymous street artist, associated with Bristol, created Girl with Balloon? -> Banksy
4. FT / medium / uk - Which London art gallery occupies the former Bankside Power Station? -> Tate Modern (accept "The Tate Modern")
5. FT / hard / international - Which Dutch painter created Girl with a Pearl Earring? -> Johannes Vermeer (accept "Vermeer", "Jan Vermeer")
6. MC / easy / international / pos 4 - Who painted the ceiling of the Sistine Chapel? -> Michelangelo (others Raphael, Donatello, Botticelli)
7. MC / medium / uk / pos 2 - Which sculptor created the Angel of the North? -> Antony Gormley (others Henry Moore, Barbara Hepworth, Anish Kapoor)
8. MC / hard / international / pos 3 - Which Japanese artist created the woodblock print known as The Great Wave? -> Katsushika Hokusai (write option as "Hokusai"; others Hiroshige, Utamaro, Kuniyoshi)
9. TF / medium / uk - True or false: the Turner Prize is named after the painter J. M. W. Turner. -> true
10. NUM / medium / international - In Greek mythology, how many Muses were there? -> 9, unit "Muses"

## brain-teasers-001 (category: "Brain Teasers", file: brain-teasers-001.json)

Sources for this category may include Britannica, dictionaries (Oxford, Cambridge, Collins, Merriam-Webster), the Royal Mint, BBC Bitesize, university maths outreach (e.g. NRICH), and official game publishers (Hasbro, FIDE).

1. FT / easy / international - What name is given to a word or phrase that reads the same backwards as forwards, such as "level"? -> Palindrome
2. FT / easy / international - Which month of the year has the fewest days? -> February
3. FT / medium / uk - On a standard London Monopoly board, which is the most expensive property? -> Mayfair
4. FT / medium / international - In Roman numerals, which letter stands for 500? -> D
5. FT / hard / international - What name is given to a sentence that uses every letter of the alphabet, such as "The quick brown fox jumps over the lazy dog"? -> Pangram
6. MC / easy / international / pos 2 - How many sides does a hexagon have? -> "6" (options as strings: "5", "6", "7", "8")
7. MC / medium / international / pos 4 - How many squares are there on a standard chessboard (counting only the individual small squares)? -> "64" (others "36", "49", "81")
8. MC / hard / uk / pos 1 - Before decimalisation in 1971, how many pence were there in a pound? -> "240" (others "100", "144", "360")
9. TF / medium / uk - True or false: a "baker's dozen" is thirteen. -> true
10. NUM / medium / uk - How many sides does a 50p coin have? -> 7, unit "sides"
