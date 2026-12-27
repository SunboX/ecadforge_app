import assert from 'node:assert/strict'
import test from 'node:test'
import { EcadParserService } from '../../src/core/ecad/EcadParserService.mjs'
import { EcadRendererService } from '../../src/core/ecad/EcadRendererService.mjs'

/** Check a square symbol and a pin with separate name and number fonts. */
test('Altium symbols keep zero corner radii and the two pin fonts from the sheet', () => {
    const source = new TextEncoder().encode(
        [
            '|HEADER=Schematic Document',
            '|RECORD=31|UseCustomSheet=T|CustomX=200|CustomY=120|BorderOn=F|TitleBlockOn=F' +
                '|FontIdCount=3|FontName1=Times New Roman|Size1=10' +
                '|FontName2=Arial|Size2=5|FontName3=Courier New|Size3=4',
            '|RECORD=1|IndexInSheet=1|LibReference=TEST_BOX|Location.X=70|Location.Y=60' +
                '|PartCount=2|CurrentPartId=1|DisplayModeCount=1|OwnerPartId=-1',
            '|RECORD=10|OwnerIndex=1|OwnerPartId=1|Location.X=40|Location.Y=40' +
                '|Corner.X=100|Corner.Y=80|CornerXRadius=0|CornerYRadius=0',
            '|RECORD=2|OwnerIndex=1|OwnerPartId=1|Location.X=100|Location.Y=60' +
                '|PinLength=10|Name=OUT|Designator=A2|PinConglomerate=56' +
                '|PinName_PositionConglomerate=16|Name_CustomFontID=2' +
                '|PinDesignator_PositionConglomerate=16|Designator_CustomFontID=3'
        ].join('\u0000')
    )
    const sheet = EcadParserService.parseArrayBuffer(
        'symbol.SchDoc',
        source.buffer
    )
    const svg = EcadRendererService.renderSchematic(sheet)

    assert.match(svg, /class="schematic-rounded-rectangle"[^>]*rx="0" ry="0"/u)
    assert.match(
        svg,
        /class="schematic-pin-name"[^>]*font-size="4" font-family="Arial"[^>]*>OUT</u
    )
    assert.match(
        svg,
        /class="schematic-pin-number"[^>]*font-size="3" font-family="Courier New"[^>]*>A2</u
    )
})
